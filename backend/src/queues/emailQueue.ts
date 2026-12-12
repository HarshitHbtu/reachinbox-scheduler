import { Queue } from "bullmq";
import { redisConnectionOptions } from "../config/redis";
import { prisma } from "../config/prisma";

export const EMAIL_QUEUE_NAME = "email-send-queue";

export interface EmailJobPayload {
  emailJobId: string;
}

export const emailQueue = new Queue<EmailJobPayload>(EMAIL_QUEUE_NAME, {
  connection: redisConnectionOptions,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 5000,
    },
    removeOnComplete: {
      age: 86400, // Keep completed jobs in Bull Board for 24h
      count: 2000,
    },
    removeOnFail: {
      age: 86400 * 3,
    },
  },
});

export async function reconcilePendingJobs(): Promise<void> {
  const pendingJobs = await prisma.emailJob.findMany({
    where: {
      status: { in: ["SCHEDULED", "RATE_LIMITED", "PROCESSING"] },
    },
    select: {
      id: true,
      scheduledAt: true,
    },
  });

  let restored = 0;

  for (const jobRecord of pendingJobs) {
    const existingBullJob = await emailQueue.getJob(jobRecord.id);
    if (!existingBullJob) {
      const delay = Math.max(0, jobRecord.scheduledAt.getTime() - Date.now());
      await emailQueue.add(
        "send-email",
        { emailJobId: jobRecord.id },
        {
          jobId: jobRecord.id,
          delay,
        }
      );
      restored++;
    }
  }

  console.log(
    `[Scheduler] Startup check complete: ${pendingJobs.length} pending in DB, ${restored} restored to BullMQ.`
  );
}