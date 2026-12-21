import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import { managerDashboardQuerySchema } from "./dashboard.validation.js";
import { getManagerDashboard } from "./dashboard.service.js";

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
