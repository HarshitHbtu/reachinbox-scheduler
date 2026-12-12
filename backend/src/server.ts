import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { prisma } from "./config/prisma";
import authRoutes from "./routes/authRoutes";
import slackRoutes from "./routes/slackRoutes";
import emailRoutes from "./routes/emailRoutes";
import { BULL_BOARD_PATH, createBullBoardRouter } from "./routes/bullBoard";
import { reconcilePendingJobs } from "./queues/emailQueue";
import { startEmailWorker } from "./queues/emailWorker";
import {
  ensureEmailsIndex,
  backfillEmailsToElastic,
} from "./services/elasticService";
import uploadRoutes, { UPLOADS_DIR } from "./routes/uploadRoutes";

const app = express();
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT) || 4000;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json({ limit: "20mb" }));
app.use("/uploads", express.static(UPLOADS_DIR));
app.use(cookieParser());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/api/senders", async (_req, res) => {
  const senders = await prisma.senderAccount.findMany({
    where: { isActive: true },
    select: { id: true, name: true, email: true, hourlyLimit: true },
  });
  res.json({ senders });
});

app.use("/api/auth", authRoutes);
app.use("/api/slack", slackRoutes);
app.use("/api/emails", emailRoutes);
app.use("/api/uploads", uploadRoutes);
app.use(BULL_BOARD_PATH, createBullBoardRouter());

async function bootstrap() {
  await ensureEmailsIndex();
  await backfillEmailsToElastic();
  await reconcilePendingJobs();

  const worker = startEmailWorker();

  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`BullMQ Dashboard: http://localhost:${PORT}${BULL_BOARD_PATH}`);
  });

  const shutdown = async () => {
    console.log("\nShutting down gracefully...");
    await worker.close();
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});