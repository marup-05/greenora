import { z } from "zod";
import { AppError } from "./app-error.js";

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid identifier");

export function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function createSafeHttpUrlSchema(message = "URL must be a valid http(s) URL") {
  return z
    .string()
    .trim()
    .url(message)
    .max(2048, "URL is too long")
    .refine(isSafeHttpUrl, "Only http and https URLs are allowed");
}

export function formatZodIssues(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): Array<{ field: string; message: string }> {
  return issues.map((issue) => ({
    field:
      issue.path.length > 0
        ? issue.path.map((part) => String(part)).join(".")
        : "request",
    message: issue.message,
  }));
}

/**
 * Validates unknown input and throws a consistent AppError on failure.
 */
export function parseInput<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
  message = "Validation failed",
): z.infer<TSchema> {
  const result = schema.safeParse(input);

  if (!result.success) {
    const details = formatZodIssues(result.error.issues);
    throw new AppError(400, "VALIDATION_ERROR", message, details);
  }

  return result.data;
}
