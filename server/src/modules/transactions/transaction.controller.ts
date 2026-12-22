import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import { listAdminTransactions } from "./transaction.service.js";
import { adminTransactionListQuerySchema } from "./transaction.validation.js";

export async function listAdminTransactionsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    adminTransactionListQuerySchema,
    req.query,
    "Invalid transaction query parameters",
  );
  const data = await listAdminTransactions(query);
  res.status(200).json({ success: true, data });
}
