import { Router } from "express";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { emailQueue } from "../queues/emailQueue";
import {
  bulkIndexEmails,
  searchEmailsInElastic,
} from "../services/elasticService";
import {
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/authMiddleware";

const router = Router();

const attachmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  mimeType: z.string(),
  size: z.number().int().nonnegative(),
  storedFilename: z.string(),
  url: z.string(),
});

const scheduleSchema = z.object({
  senderId: z.uuid().optional(),
  subject: z.string().min(1, "Subject is required").max(255),
  body: z.string().min(1, "Body is required"),
  recipients: z
    .array(z.email())
    .min(1, "At least one valid recipient email is required"),
  startTime: z.string().datetime({ offset: true }).or(z.string().min(1)),
  delaySeconds: z.coerce.number().int().min(1).max(3600).default(2),
  hourlyLimit: z.coerce.number().int().min(1).max(10000).optional(),
  attachments: z.array(attachmentSchema).optional().default([]),
});

router.post("/schedule", requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = scheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Validation failed",
      details: parsed.error.flatten(),
    });
    return;
  }

  const { subject, body, recipients, startTime, delaySeconds, hourlyLimit, attachments } =
    parsed.data;
  const userId = req.user!.id;

  const startDate = new Date(startTime);
  if (Number.isNaN(startDate.getTime())) {
    res.status(400).json({ error: "Invalid startTime format" });
    return;
  }

  const sender = parsed.data.senderId
    ? await prisma.senderAccount.findUnique({ where: { id: parsed.data.senderId } })
    : await prisma.senderAccount.findFirst({ where: { isActive: true } });

  if (!sender) {
    res.status(404).json({ error: "No active sender account found. Run seed first." });
    return;
  }

  const uniqueRecipients = Array.from(
    new Set(recipients.map((email) => email.trim().toLowerCase()))
  );

  const minDelaySeconds = Math.max(
    delaySeconds,
    Math.ceil((Number(process.env.MIN_SEND_DELAY_MS) || 2000) / 1000)
  );

  const jobsToCreate = uniqueRecipients.map((recipientEmail, index) => {
    const scheduledAt = new Date(
      startDate.getTime() + index * minDelaySeconds * 1000
    );

    const idempotencyKey = crypto
      .createHash("sha256")
      .update(`${userId}|${sender.id}|${recipientEmail}|${subject}|${scheduledAt.toISOString()}`)
      .digest("hex");

    return {
      userId,
      senderId: sender.id,
      recipientEmail,
      subject,
      body,
      scheduledAt,
      delaySeconds: minDelaySeconds,
      hourlyLimit: hourlyLimit ?? sender.hourlyLimit,
      attachments: attachments.length > 0 ? attachments : undefined,
      idempotencyKey,
      status: "SCHEDULED" as const,
    };
  });

  await prisma.emailJob.createMany({
    data: jobsToCreate,
    skipDuplicates: true,
  });

  const createdJobs = await prisma.emailJob.findMany({
    where: {
      idempotencyKey: { in: jobsToCreate.map((j) => j.idempotencyKey) },
    },
  });

  // Bulk index newly scheduled jobs in Elasticsearch
  try {
    await bulkIndexEmails(
      createdJobs.map((j) => ({
        id: j.id,
        userId: j.userId,
        senderId: j.senderId,
        senderName: sender.name,
        senderEmail: sender.email,
        recipientEmail: j.recipientEmail,
        subject: j.subject,
        body: j.body,
        status: j.status,
        scheduledAt: j.scheduledAt.toISOString(),
        sentAt: j.sentAt ? j.sentAt.toISOString() : null,
        etherealUrl: j.etherealUrl,
        errorMessage: j.errorMessage,
      }))
    );
  } catch (err) {
    console.error("[Elasticsearch] Failed to bulk index scheduled emails:", err);
  }

  // Enqueue into BullMQ with exact delays
  const now = Date.now();
  await emailQueue.addBulk(
    createdJobs
      .filter((j) => j.status === "SCHEDULED")
      .map((j) => ({
        name: "send-email",
        data: { emailJobId: j.id },
        opts: {
          jobId: j.id,
          delay: Math.max(0, j.scheduledAt.getTime() - now),
        },
      }))
  );

  res.status(201).json({
    message: `Scheduled ${createdJobs.length} emails successfully`,
    count: createdJobs.length,
    sender: { id: sender.id, email: sender.email },
    jobs: createdJobs.map((j) => ({
      id: j.id,
      recipientEmail: j.recipientEmail,
      scheduledAt: j.scheduledAt,
      status: j.status,
    })),
  });
});

router.get("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const tab = req.query.tab === "sent" ? "sent" : "scheduled";
  const searchQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

  const statuses =
    tab === "sent"
      ? ["SENT", "FAILED"]
      : ["SCHEDULED", "RATE_LIMITED", "PROCESSING"];

  // Use Elasticsearch whenever a search term is provided
  if (searchQuery.length > 0) {
    try {
      const { emails, total } = await searchEmailsInElastic({
        userId,
        statuses,
        query: searchQuery,
        page,
        limit,
        tab,
      });

      res.json({
        source: "elasticsearch",
        emails,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
      return;
    } catch (err) {
      console.error("[Elasticsearch] Search failed, falling back to Postgres:", err);
    }
  }

  const [emails, total] = await Promise.all([
    prisma.emailJob.findMany({
      where: {
        userId,
        status: { in: statuses as never },
      },
      include: {
        sender: { select: { name: true, email: true } },
      },
      orderBy: tab === "sent" ? { sentAt: "desc" } : { scheduledAt: "asc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.emailJob.count({
      where: {
        userId,
        status: { in: statuses as never },
      },
    }),
  ]);

  res.json({
    source: "postgres",
    emails,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

// Live counts for the sidebar badges (Scheduled & Sent)
router.get("/counts", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;

  const [scheduled, sent] = await Promise.all([
    prisma.emailJob.count({
      where: {
        userId,
        status: { in: ["SCHEDULED", "RATE_LIMITED", "PROCESSING"] },
      },
    }),
    prisma.emailJob.count({
      where: {
        userId,
        status: { in: ["SENT", "FAILED"] },
      },
    }),
  ]);

  res.json({ scheduled, sent });
});

// Single email detail view
router.get("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  const email = await prisma.emailJob.findFirst({
    where: {
      id: req.params.id as string,
      userId: req.user!.id,
    },
    include: {
      sender: { select: { name: true, email: true } },
    },
  });

  if (!email) {
    res.status(404).json({ error: "Email not found" });
    return;
  }

  res.json({ email });
});

export default router;