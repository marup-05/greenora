import { z } from "zod";
import { AppError } from "./app-error.js";

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid identifier");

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
