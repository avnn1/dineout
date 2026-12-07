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

export const uploadRequestMenuFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LIMITS.requestMenuFileBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf" || file.mimetype.startsWith("image/")) {
      cb(null, true);
      return;
    }
    cb(new Error("INVALID_REQUEST_FILE"));
  },
});

async function persistUpload(
  blobPrefix: string,
  filename: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  if (hasBlobToken()) {
    const blob = await put(`${blobPrefix}/${filename}`, buffer, {
      access: "public",
      contentType,
      addRandomSuffix: false,
    });
    return blob.url;
  }
  if (process.env.VERCEL) {
    throw badRequest("Menu image storage is not configured (missing BLOB_READ_WRITE_TOKEN)");
  }
  await ensureUploadDir();
  await fs.writeFile(path.join(UPLOAD_DIR, filename), buffer);
  return filename;
}

async function optimizeMenuImage(buffer: Buffer): Promise<Buffer> {
  try {
    return await sharp(buffer)
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw badRequest("Gagal membaca gambar menu");
  }
}

export async function saveMenuImage(buffer: Buffer): Promise<string> {
  const output = await optimizeMenuImage(buffer);
  return persistUpload("menus", `${randomId()}.webp`, output, "image/webp");
}

export async function saveRequestMenuFile(file: Express.Multer.File): Promise<{
  path: string;
  fileType: "image" | "pdf";
  fileName: string;
}> {
  const fileName = file.originalname.slice(0, 200);
  if (file.mimetype === "application/pdf") {
    if (file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw badRequest("File PDF tidak valid");
    }
    const storedPath = await persistUpload("requests", `${randomId()}.pdf`, file.buffer, "application/pdf");
    return { path: storedPath, fileType: "pdf", fileName };
  }
  const output = await optimizeMenuImage(file.buffer);
  const storedPath = await persistUpload("requests", `${randomId()}.webp`, output, "image/webp");
  return { path: storedPath, fileType: "image", fileName };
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
