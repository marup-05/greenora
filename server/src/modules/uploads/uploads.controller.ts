import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { isSafeHttpUrl } from "../../utils/validation.js";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function hasValidImageMagicBytes(buffer: Buffer, mimetype: string): boolean {
  if (buffer.length < 12) return false;

  if (mimetype === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimetype === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }

  if (mimetype === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
}

interface ImgBBResponse {
  success?: boolean;
  data?: {
    url?: string;
    display_url?: string;
  };
  error?: {
    message?: string;
  };
}

export async function uploadImage(req: Request, res: Response): Promise<void> {
  if (!env.imgbbApiKey) {
    res.status(503).json({
      success: false,
      message: "Image upload service is not configured.",
      errorCode: "UPLOAD_UNAVAILABLE",
    });
    return;
  }

  const file = req.file;
  if (!file) {
    res.status(400).json({
      success: false,
      message: "No image file provided.",
      errorCode: "VALIDATION_ERROR",
    });
    return;
  }

  if (
    !ALLOWED_MIME_TYPES.has(file.mimetype) ||
    !hasValidImageMagicBytes(file.buffer, file.mimetype)
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid image file. Only JPG, PNG, and WebP images are allowed.",
      errorCode: "INVALID_FILE_TYPE",
    });
    return;
  }

  try {
    const safeFilename = (file.originalname || "upload.jpg")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 80);

    const formData = new FormData();
    formData.append(
      "image",
      new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
      safeFilename,
    );

    const endpoint = new URL("https://api.imgbb.com/1/upload");
    endpoint.searchParams.set("key", env.imgbbApiKey);

    const response = await fetch(endpoint, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(15_000),
    });

    const payload = (await response.json()) as ImgBBResponse;
    const imageUrl = payload.data?.display_url || payload.data?.url;

    if (!response.ok || !payload.success || !imageUrl || !isSafeHttpUrl(imageUrl)) {
      res.status(502).json({
        success: false,
        message: "Failed to upload image to hosting provider.",
        errorCode: "UPLOAD_FAILED",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: { imageUrl },
    });
  } catch {
    res.status(502).json({
      success: false,
      message: "Image upload request failed. Please try again.",
      errorCode: "UPLOAD_FAILED",
    });
  }
}
