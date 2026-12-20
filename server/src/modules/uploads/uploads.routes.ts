import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { uploadImage } from "./uploads.controller.js";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
});

export const uploadsRouter = Router();

uploadsRouter.post(
  "/image",
  (req: Request, res: Response, next: NextFunction) => {
    upload.single("image")(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        const message =
          err.code === "LIMIT_FILE_SIZE"
            ? "Image must be 5 MB or smaller."
            : err.message;
        res.status(400).json({
          success: false,
          message,
          errorCode: "UPLOAD_VALIDATION_ERROR",
        });
        return;
      }

      if (err) {
        next(err);
        return;
      }

      next();
    });
  },
  uploadImage,
);
