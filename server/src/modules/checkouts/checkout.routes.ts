import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware.js";
import {
  cancelCheckoutGroupHandler,
  createCheckoutHandler,
  createStripeSessionHandler,
  getCheckoutGroupHandler,
  verifyStripeSessionHandler,
} from "./checkout.controller.js";

export const checkoutsRouter = Router();

checkoutsRouter.use(requireAuth, requireRole("CUSTOMER"));
checkoutsRouter.post("/", createCheckoutHandler);
checkoutsRouter.get("/:id", getCheckoutGroupHandler);
checkoutsRouter.post("/:id/cancel", cancelCheckoutGroupHandler);

export const paymentsRouter = Router();

paymentsRouter.post(
  "/stripe/checkout-session",
  requireAuth,
  requireRole("CUSTOMER"),
  createStripeSessionHandler,
);
paymentsRouter.post(
  "/stripe/verify-session",
  requireAuth,
  requireRole("CUSTOMER"),
  verifyStripeSessionHandler,
);
