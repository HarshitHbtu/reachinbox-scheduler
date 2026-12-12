import { Worker, DelayedError, type Job } from "bullmq";
import { redisConnectionOptions } from "../config/redis";
import { prisma } from "../config/prisma";
import { sendViaEthereal, type StoredAttachment } from "../services/smtpService";
import { notifySlackRateLimit } from "../services/slackService";
import { updateEmailInElastic } from "../services/elasticService";
import {
  consumeHourlySlot,
  claimSlackNotificationLock,
} from "./rateLimiter";
import { EMAIL_QUEUE_NAME, type EmailJobPayload } from "./emailQueue";

const WORKER_CONCURRENCY = Number(process.env.WORKER_CONCURRENCY) || 5;
const MIN_SEND_DELAY_MS = Number(process.env.MIN_SEND_DELAY_MS) || 2000;
const DEFAULT_HOURLY_LIMIT =
  Number(process.env.MAX_EMAILS_PER_HOUR_PER_SENDER) || 200;

export function startEmailWorker(): Worker<EmailJobPayload> {
  const worker = new Worker<EmailJobPayload>(
    EMAIL_QUEUE_NAME,
    async (job: Job<EmailJobPayload>, token?: string) => {
      const { emailJobId } = job.data;

      const emailJob = await prisma.emailJob.findUnique({
        where: { id: emailJobId },
        include: { sender: true },
      });

      if (!emailJob) {
        console.warn(`[Worker] Job ${emailJobId} not found in DB, skipping.`);
        return;
      }

      // 1. Strict Idempotency Guard
      if (emailJob.status === "SENT") {
        console.log(`[Worker] Job ${emailJobId} already SENT, skipping duplicate.`);
        return;
      }

      // 2. Enforce Distributed Hourly Rate Limit per Sender
      const effectiveHourlyLimit =
        emailJob.hourlyLimit || emailJob.sender.hourlyLimit || DEFAULT_HOURLY_LIMIT;

      const minGapMs = Math.max(MIN_SEND_DELAY_MS, emailJob.delaySeconds * 1000);

      const rateLimit = await consumeHourlySlot(
        emailJob.senderId,
        effectiveHourlyLimit,
        minGapMs
      );

      if (!rateLimit.allowed && rateLimit.nextRunAt) {
        console.log(
          `[Worker] Rate limit (${effectiveHourlyLimit}/hr) hit for ${emailJob.sender.email}. ` +
            `Rescheduling job ${emailJobId} to ${rateLimit.nextRunAt.toISOString()}`
        );

        await prisma.emailJob.update({
          where: { id: emailJobId },
          data: {
            status: "RATE_LIMITED",
            scheduledAt: rateLimit.nextRunAt,
          },
        });

        await updateEmailInElastic(emailJobId, {
          status: "RATE_LIMITED",
          scheduledAt: rateLimit.nextRunAt.toISOString(),
        });

        const shouldNotify = await claimSlackNotificationLock(
          emailJob.senderId,
          rateLimit.windowKey
        );
        if (shouldNotify) {
          await notifySlackRateLimit({
            userId: emailJob.userId,
            senderEmail: emailJob.sender.email,
            hourlyLimit: effectiveHourlyLimit,
            nextAvailableAt: rateLimit.nextRunAt,
          });
        }

        await job.moveToDelayed(rateLimit.nextRunAt.getTime(), token);
        throw new DelayedError();
      }

      // 3. Mark Processing & Send via Ethereal SMTP
      await prisma.emailJob.update({
        where: { id: emailJobId },
        data: { status: "PROCESSING" },
      });

      await updateEmailInElastic(emailJobId, { status: "PROCESSING" });

      
      try {
        const jobAttachments = Array.isArray(emailJob.attachments)
          ? (emailJob.attachments as unknown as StoredAttachment[])
          : [];

        const { previewUrl } = await sendViaEthereal(
          emailJob.sender,
          emailJob.recipientEmail,
          emailJob.subject,
          emailJob.body,
          jobAttachments
        );

        const sentAt = new Date();

        await prisma.emailJob.update({
          where: { id: emailJobId },
          data: {
            status: "SENT",
            sentAt,
            etherealUrl: previewUrl,
            errorMessage: null,
          },
        });

        await updateEmailInElastic(emailJobId, {
          status: "SENT",
          sentAt: sentAt.toISOString(),
          etherealUrl: previewUrl,
          errorMessage: null,
        });

        console.log(
          `[Worker] SENT ${emailJobId} -> ${emailJob.recipientEmail} (Preview: ${previewUrl})`
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown SMTP error";
        await prisma.emailJob.update({
          where: { id: emailJobId },
          data: {
            status: "FAILED",
            errorMessage: message,
          },
        });

        await updateEmailInElastic(emailJobId, {
          status: "FAILED",
          errorMessage: message,
        });

        throw err;
      }
    },
    {
      connection: redisConnectionOptions,
      concurrency: WORKER_CONCURRENCY,
      limiter: {
        max: 1,
        duration: MIN_SEND_DELAY_MS,
      },
    }
  );

  worker.on("failed", (job, err) => {
    if (err instanceof DelayedError) return;
    console.error(`[Worker] Job ${job?.id} failed:`, err.message);
  });

  console.log(
    `[Worker] Started (concurrency=${WORKER_CONCURRENCY}, minDelayMs=${MIN_SEND_DELAY_MS})`
  );

  return worker;
}