
import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { getAuthHandler } from "./config/auth.js";
import { connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import {
  apiRateLimiter,
  authRateLimiter,
  securityHeaders,
} from "./middlewares/security.middleware.js";
import { apiRouter } from "./routes/index.js";

export const app = express();

app.disable("x-powered-by");
app.use(securityHeaders);

app.use(
  cors({
    origin: env.trustedOrigins,
    credentials: true,
  }),
);

// Root API welcome route
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to Greenora API",
    status: "Running",
    version: "1.0.0",
    documentation: "/api/v1",
  });
});

async function ensureDatabaseConnection(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await connectDatabase();
    next();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[server] Database unavailable: ${message}`);
    res.status(503).json({
      success: false,
      message: "Database connection unavailable. Please try again shortly.",
      errorCode: "DATABASE_UNAVAILABLE",
    });
  }
}

// Ensure every API request waits for MongoDB before routes, Better Auth, or webhooks run.
// This middleware does not read the request body, so raw-body handlers remain intact.
app.use("/api/v1", ensureDatabaseConnection);

// Mount Better Auth handler BEFORE express.json() so it can read the raw stream.
app.all("/api/v1/auth/*splat", authRateLimiter, (req, res) => {
  return getAuthHandler()(req, res);
});

app.use(express.json({ limit: "1mb" }));

app.use("/api/v1", apiRateLimiter, apiRouter);

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app; 