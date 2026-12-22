
import cors from "cors";
import express from "express";
import { getAuthHandler } from "./config/auth.js";
import { env } from "./config/env.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import {
  apiRateLimiter,
  authRateLimiter,
  securityHeaders,
} from "./middlewares/security.middleware.js";
import { apiRouter } from "./routes/index.js";
import { stripeWebhookHandler } from "./modules/checkouts/checkout.controller.js";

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

// Mount Better Auth handler BEFORE express.json() so it can read the raw stream.
app.all("/api/v1/auth/*splat", authRateLimiter, (req, res) => {
  return getAuthHandler()(req, res);
});

// Stripe webhook MUST receive raw JSON body BEFORE express.json().
app.post(
  "/api/v1/payments/stripe/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhookHandler,
);

app.use(express.json({ limit: "1mb" }));

app.use("/api/v1", apiRateLimiter, apiRouter);

app.use(notFoundMiddleware);
app.use(errorMiddleware);
