import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  getManagerProfile,
  updateManagerProfile,
} from "./manager-profile.service.js";
import { updateManagerProfileSchema } from "./manager-profile.validation.js";

export async function getManagerProfileHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const data = await getManagerProfile(req.auth!.user);
  res.status(200).json({ success: true, data });
}

export async function updateManagerProfileHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseInput(
    updateManagerProfileSchema,
    req.body,
    "Invalid profile details",
  );
  const data = await updateManagerProfile(req.auth!.user, input);
  res.status(200).json({
    success: true,
    message: "Profile updated successfully",
    data,
  });
}
