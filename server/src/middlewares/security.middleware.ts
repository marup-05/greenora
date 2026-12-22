import type { NextFunction, Request, Response } from "express";

interface RateBucket {
  count: number;
  resetAt: number;
}

const MAX_BUCKETS = 10_000;

function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
  keyPrefix: string;
  skip?: (req: Request) => boolean;
}) {
  const buckets = new Map<string, RateBucket>();

  const prune = (now: number) => {
    if (buckets.size < MAX_BUCKETS) return;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    if (options.skip?.(req)) {
      next();
      return;
    }

    const now = Date.now();
    prune(now);

    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const key = `${options.keyPrefix}:${ip}`;
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    if (bucket.count >= options.max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      res.status(429).json({
        success: false,
        message: options.message,
        errorCode: "RATE_LIMITED",
      });
      return;
    }

    bucket.count += 1;
    next();
  };
}

/**
 * Sets baseline HTTP security headers without external dependencies.
 */
export function securityHeaders(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
}

const SENSITIVE_AUTH_PATHS = new Set([
  "/sign-in/email",
  "/sign-up/email",
  "/forget-password",
  "/request-password-reset",
  "/reset-password",
]);

/**
 * Protects credential and password-reset endpoints against brute-force abuse
 * while leaving lightweight session-check endpoints unthrottled.
 */
export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyPrefix: "auth-sensitive",
  message: "Too many authentication attempts. Please try again later.",
  skip: (req) => {
    if (req.method !== "POST") return true;
    const normalizedPath = req.path.replace(/^\/api\/v1\/auth/, "").replace(/\/+$/, "");
    return !SENSITIVE_AUTH_PATHS.has(normalizedPath);
  },
});

/**
 * General API rate limiter to prevent abusive request floods.
 */
export const apiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 300,
  keyPrefix: "api",
  message: "Too many requests. Please slow down and try again shortly.",
});

/**
 * Protects the public AI grocery assistant endpoint from quota abuse
 * while allowing guests and signed-in users to chat smoothly.
 */
export const aiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  keyPrefix: "ai-chat",
  message:
    "You have sent too many AI messages in a short time. Please wait a moment and try again.",
});
