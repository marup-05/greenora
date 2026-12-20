import cors from "cors";
import express from "express";
import { getAuthHandler } from "./config/auth.js";
import { env } from "./config/env.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import { apiRouter } from "./routes/index.js";

export const app = express();

app.disable("x-powered-by");

app.use(
  cors({
    origin: env.trustedOrigins,
    credentials: true,
  }),
);

// Mount Better Auth handler BEFORE express.json() so it can read the raw stream.
app.all("/api/v1/auth/*splat", (req, res) => {
  return getAuthHandler()(req, res);
});

app.use(express.json({ limit: "1mb" }));

app.use("/api/v1", apiRouter);

app.use(notFoundMiddleware);
app.use(errorMiddleware);
