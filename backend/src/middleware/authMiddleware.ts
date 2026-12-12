import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../config/prisma";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    name: string;
    avatarUrl: string | null;
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.cookies?.token as string | undefined;

    if (token) {
      const secret = process.env.JWT_SECRET || "dev-secret";
      const decoded = jwt.verify(token, secret) as { userId: string };
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, email: true, name: true, avatarUrl: true },
      });

      if (user) {
        req.user = user;
        next();
        return;
      }
    }

    if (process.env.ALLOW_DEV_USER === "true") {
      const devUser = await prisma.user.upsert({
        where: { email: "dev@reachinbox.local" },
        update: {},
        create: {
          googleId: "dev-local-google-id",
          email: "dev@reachinbox.local",
          name: "Dev Tester",
          avatarUrl: null,
        },
        select: { id: true, email: true, name: true, avatarUrl: true },
      });
      req.user = devUser;
      next();
      return;
    }

    res.status(401).json({ error: "Unauthorized. Please log in with Google." });
  } catch {
    res.status(401).json({ error: "Invalid or expired session." });
  }
}