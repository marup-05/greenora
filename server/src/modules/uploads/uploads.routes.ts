import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { env } from "../../config/env.js";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware.js";
import { uploadImage } from "./uploads.controller.js";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
});

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateLimitBuckets = new Map<string, RateLimitBucket>();

const PRE_REGISTRATION_WINDOW_MS = 10 * 60 * 1000;
const PRE_REGISTRATION_PER_IP_LIMIT = 10;
const PRE_REGISTRATION_GLOBAL_LIMIT = 200;

const AUTHENTICATED_WINDOW_MS = 10 * 60 * 1000;
const AUTHENTICATED_UPLOAD_LIMIT = 30;
const MAX_RATE_LIMIT_BUCKETS = 5000;

function pruneExpiredBuckets(now: number): void {
  if (rateLimitBuckets.size < MAX_RATE_LIMIT_BUCKETS) {
    return;
  }

  for (const [key, bucket] of rateLimitBuckets) {
    if (bucket.resetAt <= now) {
      rateLimitBuckets.delete(key);
    }
  }
}

function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  pruneExpiredBuckets(now);

  let bucket = rateLimitBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    rateLimitBuckets.set(key, bucket);
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function sendRateLimited(res: Response, retryAfterSeconds: number): void {
  res.setHeader("Retry-After", String(retryAfterSeconds));
  res.status(429).json({
    success: false,
    message: "Too many upload attempts. Please try again later.",
    errorCode: "RATE_LIMITED",
  });
}

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;

  if (typeof raw === "string") {
    const first = raw.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }

  return req.ip ?? req.socket.remoteAddress ?? "unknown";
}

function normalizeOrigin(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function isTrustedOrigin(req: Request): boolean {
  const originHeader = req.get("origin");
  const candidate = originHeader
    ? normalizeOrigin(originHeader)
    : normalizeOrigin(req.get("referer"));

  if (!candidate) {
    return false;
  }

  const allowedOrigins = new Set<string>();
  for (const origin of [...env.trustedOrigins, env.clientUrl, env.serverUrl]) {
    const normalized = normalizeOrigin(origin);
    if (normalized) {
      allowedOrigins.add(normalized);
    }
  }

  return allowedOrigins.has(candidate);
}

/**
 * Pre-registration uploads (e.g. profile photo on the Register page) are
 * unauthenticated by design, so they are restricted to trusted Greenora
 * origins and rate-limited per IP and globally.
 */
function preRegistrationUploadGuard(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!isTrustedOrigin(req)) {
    res.status(403).json({
      success: false,
      message: "Uploads are only allowed from trusted Greenora origins.",
      errorCode: "UNTRUSTED_ORIGIN",
    });
    return;
  }

  const ipLimit = consumeRateLimit(
    `pre-registration:ip:${getClientIp(req)}`,
    PRE_REGISTRATION_PER_IP_LIMIT,
    PRE_REGISTRATION_WINDOW_MS,
  );

  if (!ipLimit.allowed) {
    sendRateLimited(res, ipLimit.retryAfterSeconds);
    return;
  }

  const globalLimit = consumeRateLimit(
    "pre-registration:global",
    PRE_REGISTRATION_GLOBAL_LIMIT,
    PRE_REGISTRATION_WINDOW_MS,
  );

  if (!globalLimit.allowed) {
    sendRateLimited(res, globalLimit.retryAfterSeconds);
    return;
  }

  next();
}

function authenticatedUploadRateLimit(scope: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const userId = req.auth?.user.id ?? getClientIp(req);
    const result = consumeRateLimit(
      `${scope}:user:${userId}`,
      AUTHENTICATED_UPLOAD_LIMIT,
      AUTHENTICATED_WINDOW_MS,
    );

    if (!result.allowed) {
      sendRateLimited(res, result.retryAfterSeconds);
      return;
    }

    next();
  };
}

function handleSingleImageUpload(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  upload.single("image")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Image must be 5 MB or smaller."
          : err.message;
      res.status(400).json({
        success: false,
        message,
        errorCode: "UPLOAD_VALIDATION_ERROR",
      });
      return;
    }

    if (err) {
      next(err);
      return;
    }

    next();
  });
}

export const uploadsRouter = Router();

// Unauthenticated pre-registration uploads (guest registration profile photo).
uploadsRouter.post(
  "/image",
  preRegistrationUploadGuard,
  handleSingleImageUpload,
  uploadImage,
);

// Authenticated profile/avatar uploads for any active role.
uploadsRouter.post(
  "/avatar",
  requireAuth,
  requireRole("CUSTOMER", "MANAGER", "ADMIN"),
  authenticatedUploadRateLimit("avatar"),
  handleSingleImageUpload,
  uploadImage,
);

// Store/category/product media uploads for managers and admins only.
uploadsRouter.post(
  "/management/image",
  requireAuth,
  requireRole("MANAGER", "ADMIN"),
  authenticatedUploadRateLimit("management"),
  handleSingleImageUpload,
  uploadImage,
);
