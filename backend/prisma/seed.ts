import "dotenv/config";
import { prisma } from "../src/config/prisma";

const SENDER_NAMES = [
  "Alex from ReachInbox",
  "Priya from Outbox Growth",
  "Sam from Sales Team",
];

interface EtherealAccountResponse {
  user: string;
  pass: string;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
  };
}

async function createUniqueEtherealAccount(): Promise<EtherealAccountResponse> {
  const res = await fetch("https://api.nodemailer.com/user", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requestor: "reachinbox-scheduler",
      version: "1.0.0",
    }),
  });

  if (!res.ok) {
    throw new Error(`Ethereal API error: ${res.status} ${res.statusText}`);
  }

  return (await res.json()) as EtherealAccountResponse;
}

async function main() {
  const defaultHourlyLimit =
    Number(process.env.MAX_EMAILS_PER_HOUR_PER_SENDER) || 200;

  for (const name of SENDER_NAMES) {
    const existing = await prisma.senderAccount.findFirst({ where: { name } });

    if (existing) {
      console.log(`Already exists: ${existing.name} (${existing.email})`);
      continue;
    }

    const testAccount = await createUniqueEtherealAccount();

    const sender = await prisma.senderAccount.create({
      data: {
        name,
        email: testAccount.user,
        smtpHost: testAccount.smtp.host,
        smtpPort: testAccount.smtp.port,
        smtpUser: testAccount.user,
        smtpPass: testAccount.pass,
        hourlyLimit: defaultHourlyLimit,
      },
    });

    console.log(`Created sender: ${sender.name}`);
    console.log(`  Email/User : ${sender.smtpUser}`);
    console.log(`  Password   : ${sender.smtpPass}`);
    console.log(`  SMTP       : ${sender.smtpHost}:${sender.smtpPort}\n`);
  }

  console.log("Seeding complete.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });