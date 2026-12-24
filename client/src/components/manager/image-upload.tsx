"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  getErrorMessage,
  uploadAvatarImage,
  uploadManagementImage,
  validateImageFile,
} from "@/lib/api";
import { cn } from "@/lib/utils";

interface ImageUploadProps {
  value: string | null;
  onChange: (url: string | null) => void;
  scope?: "management" | "avatar";
  label: string;
  description?: string;
  error?: string;
  required?: boolean;
  aspect?: "square" | "wide";
  disabled?: boolean;
  onUploadingChange?: (uploading: boolean) => void;
}

export function ImageUpload({
  value,
  onChange,
  scope = "management",
  label,
  description = "JPG, PNG or WebP · Maximum 5 MB",
  error,
  required = false,
  aspect = "wide",
  disabled = false,
  onUploadingChange,
}: ImageUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | undefined>();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const displayUrl = previewUrl ?? value;

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      setLocalError(validationError);
      toast.error(validationError);
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setLocalError(undefined);
    setUploading(true);
    onUploadingChange?.(true);

    try {
      const imageUrl =
        scope === "avatar"
          ? await uploadAvatarImage(file)
          : await uploadManagementImage(file);
      onChange(imageUrl);
      toast.success("Image uploaded successfully.");
    } catch (uploadError) {
      URL.revokeObjectURL(objectUrl);
      setPreviewUrl(null);
      const message = getErrorMessage(uploadError);
      setLocalError(message);
      toast.error(message);
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  };

  const handleRemove = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setLocalError(undefined);
    onChange(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const displayError = error ?? localError;
  const isDisabled = disabled || uploading;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-foreground"
      >
        {label}
        {required ? (
          <span className="ml-0.5 text-destructive" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      <div
        className={cn(
          "relative overflow-hidden rounded-2xl border border-dashed border-input bg-surface",
          aspect === "square" ? "aspect-square max-w-52" : "aspect-[16/10]",
          displayError && "border-destructive",
        )}
      >
        {displayUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={displayUrl}
              alt={`${label} preview`}
              className="size-full object-cover"
            />
            {!isDisabled ? (
              <button
                type="button"
                onClick={handleRemove}
                aria-label="Remove image"
                className="absolute right-2 top-2 inline-flex size-9 items-center justify-center rounded-full bg-slate-950/70 text-white shadow-sm backdrop-blur transition-colors hover:bg-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </>
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 p-4 text-center text-muted-foreground">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-card text-primary shadow-sm">
              <ImagePlus className="size-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-medium">No image uploaded yet</span>
          </div>
        )}

        {uploading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/80 text-xs font-semibold text-primary backdrop-blur-sm">
            <Loader2 className="size-6 animate-spin" aria-hidden="true" />
            Uploading to ImgBB...
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          disabled={isDisabled}
          className="sr-only"
          aria-invalid={Boolean(displayError)}
          aria-describedby={displayError ? `${inputId}-error` : undefined}
        />
        <label
          htmlFor={inputId}
          aria-disabled={isDisabled}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-within:outline-none focus-within:ring-2 focus-within:ring-ring",
            isDisabled && "pointer-events-none opacity-60",
          )}
        >
          {uploading ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="size-3.5" aria-hidden="true" />
          )}
          {displayUrl ? "Replace image" : "Choose image"}
        </label>
        <span className="text-xs text-muted-foreground">{description}</span>
      </div>

      {displayError ? (
        <p
          id={`${inputId}-error`}
          role="alert"
          className="text-xs font-medium text-destructive"
        >
          {displayError}
        </p>
      ) : null}
    </div>
  );
}
