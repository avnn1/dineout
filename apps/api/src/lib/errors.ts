import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { logger } from "./logger.js";

export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (message: string) => new AppError(400, "BAD_REQUEST", message);
export const unauthorized = (message = "Invalid session") =>
  new AppError(401, "UNAUTHENTICATED", message);
export const forbidden = (message = "You don’t have access") => new AppError(403, "FORBIDDEN", message);
export const notFound = (message = "Not found") => new AppError(404, "NOT_FOUND", message);
export const conflict = (message: string) => new AppError(409, "CONFLICT", message);
export const tooMany = (message: string) => new AppError(429, "RATE_LIMITED", message);
export const upstream = (message: string) => new AppError(502, "UPSTREAM_ERROR", message);

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    const message = first?.message ?? "Invalid input";
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", message } });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return res
        .status(409)
        .json({ error: { code: "DUPLICATE", message: "This already exists. Check your input again." } });
    }
    if (err.code === "P2025") {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Not found" } });
    }
  }

  const message = err instanceof Error ? err.message : "Something went wrong";
  if (message === "INVALID_FILE" || message.includes("Specified file failed upload test")) {
    return res
      .status(400)
      .json({ error: { code: "INVALID_FILE", message: "File harus berupa gambar" } });
  }
  if (message === "INVALID_REQUEST_FILE") {
    return res
      .status(400)
      .json({ error: { code: "INVALID_FILE", message: "File harus berupa gambar atau PDF" } });
  }
  if (message.includes("File too large")) {
    return res
      .status(400)
      .json({ error: { code: "FILE_TOO_LARGE", message: "Ukuran file melebihi batas" } });
  }
  if (message.includes("Too many files")) {
    return res
      .status(400)
      .json({ error: { code: "TOO_MANY_FILES", message: "Jumlah file menu melebihi batas (maks. 10)" } });
  }

  logger.error({ err }, "unhandled error");
  return res
    .status(500)
    .json({ error: { code: "INTERNAL", message: "Something went wrong on the server" } });
}
