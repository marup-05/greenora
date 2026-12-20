import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";

export const authStatusRouter = Router();

authStatusRouter.get("/me", requireAuth, (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: req.auth?.user ?? null,
    },
  });
});
