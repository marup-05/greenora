import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  cancelCustomerOrder,
  getCustomerOrderById,
  getManagerOrderById,
  getManagerOrderMeta,
  listCustomerOrders,
  listManagerOrders,
  updateManagerOrderStatus,
} from "./order.service.js";
import {
  cancelCustomerOrderSchema,
  customerOrderListQuerySchema,
  managerOrderIdParamSchema,
  managerOrderListQuerySchema,
  updateManagerOrderStatusSchema,
} from "./order.validation.js";

export async function listManagerOrdersHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    managerOrderListQuerySchema,
    req.query,
    "Invalid order query parameters",
  );
  const data = await listManagerOrders(req.auth!.user, query);
  res.status(200).json({ success: true, data });
}

export async function getManagerOrderHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    managerOrderIdParamSchema,
    req.params,
    "Invalid order id",
  );
  const order = await getManagerOrderById(req.auth!.user, id);
  res.status(200).json({ success: true, data: { order } });
}

export async function updateManagerOrderStatusHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    managerOrderIdParamSchema,
    req.params,
    "Invalid order id",
  );
  const input = parseInput(updateManagerOrderStatusSchema, req.body);
  const order = await updateManagerOrderStatus(req.auth!.user, id, input);
  res.status(200).json({
    success: true,
    message: "Order status updated successfully",
    data: { order, ...getManagerOrderMeta() },
  });
}

export async function listCustomerOrdersHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    customerOrderListQuerySchema,
    req.query,
    "Invalid order query parameters",
  );
  const data = await listCustomerOrders(req.auth!.user, query);
  res.status(200).json({ success: true, data });
}

export async function getCustomerOrderHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    managerOrderIdParamSchema,
    req.params,
    "Invalid order id",
  );
  const order = await getCustomerOrderById(req.auth!.user, id);
  res.status(200).json({ success: true, data: { order } });
}

export async function cancelCustomerOrderHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    managerOrderIdParamSchema,
    req.params,
    "Invalid order id",
  );
  const input = parseInput(cancelCustomerOrderSchema, req.body ?? {});
  const order = await cancelCustomerOrder(req.auth!.user, id, input);
  res.status(200).json({
    success: true,
    message: "Order cancelled and stock restored.",
    data: { order },
  });
}
