import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import { chatWithGroceryAssistant } from "./ai.service.js";
import { aiChatRequestSchema } from "./ai.validation.js";

export async function aiChatHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseInput(
    aiChatRequestSchema,
    req.body,
    "Invalid AI chat request",
  );
  const data = await chatWithGroceryAssistant(input);
  res.status(200).json({
    success: true,
    data,
  });
}
