import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware.js";
import { listAdminTransactionsHandler } from "./transaction.controller.js";

export const adminTransactionsRouter = Router();

adminTransactionsRouter.use(requireAuth, requireRole("ADMIN"));
adminTransactionsRouter.get("/", listAdminTransactionsHandler);
