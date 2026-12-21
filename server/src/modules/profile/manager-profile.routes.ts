import { Router } from "express";
import {
  requireAuth,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import {
  getManagerProfileHandler,
  updateManagerProfileHandler,
} from "./manager-profile.controller.js";

export const managerProfileRouter = Router();

managerProfileRouter.use(requireAuth, requireRole("MANAGER"));
managerProfileRouter.get("/", getManagerProfileHandler);
managerProfileRouter.patch("/", updateManagerProfileHandler);
