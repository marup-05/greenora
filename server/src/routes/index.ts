import { Router } from "express";
import { authStatusRouter } from "../modules/auth/auth.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";
import { uploadsRouter } from "../modules/uploads/uploads.routes.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/uploads", uploadsRouter);
apiRouter.use("/", authStatusRouter);
