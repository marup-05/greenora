import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  getManagerProfileHandler,
  updateManagerProfileHandler,
} from "./manager-profile.controller.js";

export const profileRouter = Router();

profileRouter.use(requireAuth);
profileRouter.get("/", getManagerProfileHandler);
profileRouter.patch("/", updateManagerProfileHandler);
