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

function createMenuUpload(maxBytes: number) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: LIMITS.maxMenuFiles },
    fileFilter: (_req, file, cb) => {
      if (file.mimetype === "application/pdf" || file.mimetype.startsWith("image/")) {
        cb(null, true);
        return;
      }
      cb(new Error("INVALID_REQUEST_FILE"));
    },
  });
}

export const uploadMenuFiles = createMenuUpload(LIMITS.menuImageBytes);
export const uploadRequestMenuFile = createMenuUpload(LIMITS.requestMenuFileBytes);

/** Extracts uploaded files from either single-file (`req.file`) or multi-field (`req.files`) multer shapes. */
export function collectUploadedFiles(req: {
  file?: Express.Multer.File;
  files?: Express.Multer.File[] | Record<string, Express.Multer.File[]>;
}): Express.Multer.File[] {
  if (req.file) return [req.file];
  if (Array.isArray(req.files)) return req.files;
  if (req.files && typeof req.files === "object") {
    return Object.values(req.files).flat();
  }
  return [];
}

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

export interface StoredMenuFile {
  path: string;
  fileType: "image" | "pdf";
  fileName: string;
}

/** Optimizes an image or validates a PDF and writes it to Blob storage or local disk. */
export async function saveMenuFile(
  blobPrefix: "menus" | "requests",
  file: Express.Multer.File,
): Promise<StoredMenuFile> {
  const fileName = file.originalname.slice(0, 200);
  if (file.mimetype === "application/pdf") {
    if (file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw badRequest("File PDF tidak valid");
    }
    const storedPath = await persistUpload(blobPrefix, `${randomId()}.pdf`, file.buffer, "application/pdf");
    return { path: storedPath, fileType: "pdf", fileName };
  }
  const output = await optimizeMenuImage(file.buffer);
  const storedPath = await persistUpload(blobPrefix, `${randomId()}.webp`, output, "image/webp");
  return { path: storedPath, fileType: "image", fileName };
}

export async function saveMenuImage(buffer: Buffer): Promise<string> {
  const output = await optimizeMenuImage(buffer);
  return persistUpload("menus", `${randomId()}.webp`, output, "image/webp");
}

export async function saveRequestMenuFile(file: Express.Multer.File): Promise<StoredMenuFile> {
  return saveMenuFile("requests", file);
}

export async function deleteMenuFiles(paths: Array<string | null | undefined>) {
  await Promise.all(paths.map((p) => deleteMenuImage(p)));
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
