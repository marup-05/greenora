import type { Request, Response } from "express";
import { getDatabaseStatus } from "../../config/database.js";
import { env } from "../../config/env.js";

export function getHealth(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: {
      status: "ok",
      service: "greenora-api",
      environment: env.nodeEnv,
      database: getDatabaseStatus(),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
}
