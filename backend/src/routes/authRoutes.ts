import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import { prisma } from "../config/prisma";
import {
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/authMiddleware";

const isProd = process.env.NODE_ENV === "production";
const router = Router();

function getGoogleClient(): OAuth2Client {
  return new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI ||
      "http://localhost:4000/api/auth/google/callback"
  );
}

// 1. Redirect user to Google OAuth consent screen
router.get("/google", (_req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    res.status(500).json({ error: "Google OAuth is not configured in .env" });
    return;
  }

  const client = getGoogleClient();
  const authorizeUrl = client.generateAuthUrl({
    access_type: "offline",
    scope: ["openid", "email", "profile"],
    prompt: "select_account",
  });

  res.redirect(authorizeUrl);
});

// 2. Handle Google callback, upsert User, set httpOnly JWT cookie
router.get("/google/callback", async (req, res) => {
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
  const code = typeof req.query.code === "string" ? req.query.code : null;

  if (!code) {
    res.redirect(`${frontendUrl}/login?error=missing_code`);
    return;
  }

  try {
    const client = getGoogleClient();
    const { tokens } = await client.getToken(code);

    if (!tokens.id_token) {
      res.redirect(`${frontendUrl}/login?error=missing_id_token`);
      return;
    }

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) {
      res.redirect(`${frontendUrl}/login?error=invalid_profile`);
      return;
    }

    const user = await prisma.user.upsert({
      where: { googleId: payload.sub },
      update: {
        email: payload.email,
        name: payload.name || payload.email.split("@")[0],
        avatarUrl: payload.picture || null,
      },
      create: {
        googleId: payload.sub,
        email: payload.email,
        name: payload.name || payload.email.split("@")[0],
        avatarUrl: payload.picture || null,
      },
    });

    const sessionToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET || "dev-secret",
      { expiresIn: "7d" }
    );

    res.cookie("token", sessionToken, {
      httpOnly: true,
      sameSite: isProd ? "none" : "lax",
      secure: isProd,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.redirect(`${frontendUrl}/dashboard`);
  } catch (err) {
    console.error("[Google OAuth] Callback error:", err);
    res.redirect(`${frontendUrl}/login?error=oauth_failed`);
  }
});

// 3. Get current authenticated user
router.get("/me", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

// 4. Logout
router.post("/logout", (_req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    sameSite: isProd ? "none" : "lax",
    secure: isProd,
  });
  res.json({ message: "Logged out successfully" });
});

export default router;