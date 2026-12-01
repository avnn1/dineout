import fs from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import sharp from "sharp";
import { del, put } from "@vercel/blob";
import { LIMITS } from "@dineout/shared";
import { badRequest } from "./errors.js";
import { randomId } from "./crypto.js";

export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
const hasBlobToken = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

export async function ensureUploadDir() {
  if (hasBlobToken() || process.env.VERCEL) return;
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

export const uploadMenuImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LIMITS.menuImageBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("INVALID_FILE"));
      return;
    }
    cb(null, true);
  },
});

export async function saveMenuImage(buffer: Buffer): Promise<string> {
  let output: Buffer;
  try {
    output = await sharp(buffer)
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw badRequest("Couldn’t read the menu image");
  }
  const filename = `${randomId()}.webp`;
  if (hasBlobToken()) {
    const blob = await put(`menus/${filename}`, output, {
      access: "public",
      contentType: "image/webp",
      addRandomSuffix: false,
    });
    return blob.url;
  }
  if (process.env.VERCEL) {
    throw badRequest("Menu image storage is not configured (missing BLOB_READ_WRITE_TOKEN)");
  }
  await ensureUploadDir();
  await fs.writeFile(path.join(UPLOAD_DIR, filename), output);
  return filename;
}

export async function deleteMenuImage(filename: string | null | undefined) {
  if (!filename) return;
  if (/^https?:\/\//i.test(filename)) {
    if (hasBlobToken()) {
      await del(filename).catch(() => undefined);
    }
    return;
  }
  const target = path.join(UPLOAD_DIR, path.basename(filename));
  await fs.unlink(target).catch(() => undefined);
}
