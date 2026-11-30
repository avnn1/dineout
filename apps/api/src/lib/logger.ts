import pino from "pino";
import { env } from "./env.js";

/**
 * Logger with redaction. Session headers, cookies, and fields that contain
 * API keys never reach the log.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "res.headers['set-cookie']",
      "*.apiKey",
      "*.api_key",
      "*.key",
      "apiKey",
    ],
    censor: "[redacted]",
  },
  base: undefined,
});
