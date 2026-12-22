import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  adminDashboardQuerySchema,
  managerDashboardQuerySchema,
} from "./dashboard.validation.js";
import {
  getAdminDashboard,
  getCustomerDashboard,
  getManagerDashboard,
} from "./dashboard.service.js";

export async function getManagerDashboardHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    managerDashboardQuerySchema,
    req.query,
    "Invalid dashboard query parameters",
  );
  const data = await getManagerDashboard(req.auth!.user, query);
  res.status(200).json({ success: true, data });
}

export async function getAdminDashboardHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    adminDashboardQuerySchema,
    req.query,
    "Invalid dashboard query parameters",
  );
  const data = await getAdminDashboard(query);
  res.status(200).json({ success: true, data });
}

export async function getCustomerDashboardHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const data = await getCustomerDashboard(req.auth!.user);
  res.status(200).json({ success: true, data });
}
