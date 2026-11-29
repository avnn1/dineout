import crypto from "node:crypto";

export function randomId(): string {
  return crypto.randomUUID();
}
