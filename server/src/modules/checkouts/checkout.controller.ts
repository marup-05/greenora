import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  cancelPendingCheckoutForCustomer,
  createCheckout,
  createOrReuseStripeSession,
  getCheckoutGroupForCustomer,
  verifyStripeCheckoutSession,
} from "./checkout.service.js";
import {
  checkoutGroupIdParamSchema,
  createCheckoutSchema,
  createStripeSessionSchema,
  verifyStripeSessionSchema,
} from "./checkout.validation.js";

export async function createCheckoutHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseInput(
    createCheckoutSchema,
    req.body,
    "Invalid checkout request",
  );
  const data = await createCheckout(req.auth!.user, input);
  res.status(201).json({
    success: true,
    message: "Checkout created. Redirecting to Stripe.",
    data,
  });
}

export async function getCheckoutGroupHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    checkoutGroupIdParamSchema,
    req.params,
    "Invalid checkout id",
  );
  const data = await getCheckoutGroupForCustomer(req.auth!.user, id);
  res.status(200).json({ success: true, data });
}

export async function cancelCheckoutGroupHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    checkoutGroupIdParamSchema,
    req.params,
    "Invalid checkout id",
  );
  const data = await cancelPendingCheckoutForCustomer(req.auth!.user, id);
  res.status(200).json({
    success: true,
    message: "Checkout cancelled and reserved stock restored.",
    data,
  });
}

export async function createStripeSessionHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { checkoutGroupId } = parseInput(
    createStripeSessionSchema,
    req.body,
    "Invalid checkout group id",
  );
  const data = await createOrReuseStripeSession(req.auth!.user, checkoutGroupId);
  res.status(200).json({ success: true, data });
}

export async function verifyStripeSessionHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { checkoutGroupId, sessionId } = parseInput(
    verifyStripeSessionSchema,
    req.body,
    "Invalid Stripe verification request",
  );
  const data = await verifyStripeCheckoutSession(
    req.auth!.user,
    checkoutGroupId,
    sessionId,
  );
  res.status(200).json({ success: true, data });
}
