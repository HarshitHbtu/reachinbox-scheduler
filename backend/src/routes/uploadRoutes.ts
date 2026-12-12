import { Router } from "express";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { z } from "zod";
import { requireAuth } from "../middleware/authMiddleware";

const router = Router();
export const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const uploadSchema = z.object({
  name: z.string().min(1).max(255),
  mimeType: z.string(),
  dataUrl: z.string().startsWith("data:image/"),
});

router.post("/", requireAuth, async (req, res) => {
  const parsed = uploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid image upload payload" });
    return;
  }

  const { name, mimeType, dataUrl } = parsed.data;
  const ext = ALLOWED_MIME_TYPES[mimeType.toLowerCase()];

  if (!ext) {
    res
      .status(400)
      .json({ error: "Only PNG, JPG, WEBP, and GIF images are supported" });
    return;
  }

  const base64Part = dataUrl.split(",")[1];
  if (!base64Part) {
    res.status(400).json({ error: "Malformed image data" });
    return;
  }

  const buffer = Buffer.from(base64Part, "base64");
  const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

  if (buffer.length > MAX_BYTES) {
    res.status(400).json({ error: "Image exceeds 10 MB limit" });
    return;
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });

  const id = crypto.randomUUID();
  const storedFilename = `${id}${ext}`;
  const fullPath = path.join(UPLOADS_DIR, storedFilename);

  await fs.writeFile(fullPath, buffer);

  res.status(201).json({
    attachment: {
      id,
      name: path.basename(name),
      mimeType,
      size: buffer.length,
      storedFilename,
      url: `/uploads/${storedFilename}`,
    },
  });
});

export default router;