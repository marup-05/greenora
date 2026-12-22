import { Router } from "express";
import { aiRateLimiter } from "../../middlewares/security.middleware.js";
import { aiChatHandler } from "./ai.controller.js";

export const aiRouter = Router();

// Intentionally public so guests, customers, store managers, and admins can chat.
aiRouter.post("/chat", aiRateLimiter, aiChatHandler);
