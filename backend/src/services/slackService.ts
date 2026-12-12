import { prisma } from "../config/prisma";

export async function notifySlackRateLimit(params: {
  userId: string;
  senderEmail: string;
  hourlyLimit: number;
  nextAvailableAt: Date;
}): Promise<boolean> {
  const integration = await prisma.slackIntegration.findUnique({
    where: { userId: params.userId },
  });

  if (!integration?.webhookUrl) {
    return false; // User has not connected Slack — safely skip
  }

  const payload = {
    text: `⚠️ Rate Limit Reached for ${params.senderEmail}`,
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: "⚠️ ReachInbox Email Rate Limit Hit",
        },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: `*Sender:*\n${params.senderEmail}` },
          {
            type: "mrkdwn",
            text: `*Hourly Limit:*\n${params.hourlyLimit} emails/hr`,
          },
          {
            type: "mrkdwn",
            text: `*Next Window Starts:*\n${params.nextAvailableAt.toUTCString()}`,
          },
          {
            type: "mrkdwn",
            text: `*Action Taken:*\nRemaining jobs rescheduled automatically`,
          },
        ],
      },
    ],
  };

  try {
    const res = await fetch(integration.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      console.error(
        `[Slack] Webhook failed (${res.status}): ${await res.text()}`
      );
      return false;
    }

    console.log(
      `[Slack] Sent rate-limit notification to ${integration.channelName || "connected channel"}`
    );
    return true;
  } catch (err) {
    console.error("[Slack] Error posting webhook:", err);
    return false;
  }
}