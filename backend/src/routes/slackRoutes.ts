import { Router } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../config/prisma";
import {
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/authMiddleware";

const router = Router();

interface SlackOAuthAccessResponse {
  ok: boolean;
  error?: string;
  access_token?: string;
  team?: { id?: string; name?: string };
  incoming_webhook?: {
    url?: string;
    channel?: string;
    channel_id?: string;
  };
}

// 1. Check whether the logged-in user has Slack connected
router.get("/status", requireAuth, async (req: AuthenticatedRequest, res) => {
  const integration = await prisma.slackIntegration.findUnique({
    where: { userId: req.user!.id },
    select: {
      teamName: true,
      channelName: true,
      connectedAt: true,
    },
  });

  if (!integration) {
    res.json({ connected: false });
    return;
  }

  res.json({
    connected: true,
    teamName: integration.teamName,
    channelName: integration.channelName,
    connectedAt: integration.connectedAt,
  });
});

// 2. Start real Slack OAuth authorize flow
router.get("/connect", requireAuth, (req: AuthenticatedRequest, res) => {
  const clientId = process.env.SLACK_CLIENT_ID;
  const redirectUri =
    process.env.SLACK_REDIRECT_URI ||
    "http://localhost:4000/api/slack/callback";

  if (!clientId || !process.env.SLACK_CLIENT_SECRET) {
    res.status(500).json({ error: "Slack OAuth is not configured in .env" });
    return;
  }

  // Signed state binds the OAuth callback securely to the logged-in user
  const state = jwt.sign(
    { userId: req.user!.id, purpose: "slack_oauth" },
    process.env.JWT_SECRET || "dev-secret",
    { expiresIn: "10m" }
  );

  const params = new URLSearchParams({
    client_id: clientId,
    scope: "incoming-webhook",
    redirect_uri: redirectUri,
    state,
  });

  res.redirect(`https://slack.com/oauth/v2/authorize?${params.toString()}`);
});

// 3. Exchange Slack code for incoming webhook URL & store per user
router.get("/callback", async (req, res) => {
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
  const code = typeof req.query.code === "string" ? req.query.code : null;
  const state = typeof req.query.state === "string" ? req.query.state : null;

  if (!code || !state) {
    res.redirect(`${frontendUrl}/dashboard?slack=error_missing_params`);
    return;
  }

  try {
    const decoded = jwt.verify(
      state,
      process.env.JWT_SECRET || "dev-secret"
    ) as { userId: string; purpose: string };

    if (decoded.purpose !== "slack_oauth") {
      res.redirect(`${frontendUrl}/dashboard?slack=error_invalid_state`);
      return;
    }

    const redirectUri =
      process.env.SLACK_REDIRECT_URI ||
      "http://localhost:4000/api/slack/callback";

    const tokenRes = await fetch("https://slack.com/api/oauth.v2.access", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.SLACK_CLIENT_ID || "",
        client_secret: process.env.SLACK_CLIENT_SECRET || "",
        code,
        redirect_uri: redirectUri,
      }),
    });

    const data = (await tokenRes.json()) as SlackOAuthAccessResponse;

    if (!data.ok || !data.incoming_webhook?.url) {
      console.error("[Slack OAuth] Token exchange failed:", data.error);
      res.redirect(`${frontendUrl}/dashboard?slack=error_exchange_failed`);
      return;
    }

    await prisma.slackIntegration.upsert({
      where: { userId: decoded.userId },
      update: {
        webhookUrl: data.incoming_webhook.url,
        channelName: data.incoming_webhook.channel || null,
        teamName: data.team?.name || null,
        accessToken: data.access_token || null,
        connectedAt: new Date(),
      },
      create: {
        userId: decoded.userId,
        webhookUrl: data.incoming_webhook.url,
        channelName: data.incoming_webhook.channel || null,
        teamName: data.team?.name || null,
        accessToken: data.access_token || null,
      },
    });

    console.log(
      `[Slack OAuth] Connected user ${decoded.userId} to ${data.team?.name} (${data.incoming_webhook.channel})`
    );

    res.redirect(`${frontendUrl}/dashboard?slack=connected`);
  } catch (err) {
    console.error("[Slack OAuth] Callback error:", err);
    res.redirect(`${frontendUrl}/dashboard?slack=error_callback`);
  }
});

// 4. Disconnect Slack (rate-limit hits will silently skip notifications)
router.delete(
  "/disconnect",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    await prisma.slackIntegration.deleteMany({
      where: { userId: req.user!.id },
    });
    res.json({ connected: false, message: "Slack disconnected successfully" });
  }
);

export default router;