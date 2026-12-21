export interface ApiErrorDetail {
  field?: string;
  message?: string;
}

export class ApiError extends Error {
  status: number;
  errorCode?: string;
  details?: ApiErrorDetail[];

  constructor(
    message: string,
    status: number,
    errorCode?: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errorCode = errorCode;
    this.details = details;
  }
}

interface ApiEnvelope<T> {
  success?: boolean;
  message?: string;
  errorCode?: string;
  details?: ApiErrorDetail[];
  data?: T;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, formData, signal } = options;
  const headers: HeadersInit = {};
  let requestBody: BodyInit | undefined;

  if (formData) {
    requestBody = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    requestBody = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers,
      body: requestBody,
      credentials: "include",
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(
      "Unable to reach the Greenora server. Please check your connection and try again.",
      0,
      "NETWORK_ERROR",
    );
  }

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || payload?.success === false) {
    throw new ApiError(
      payload?.message || "Something went wrong. Please try again.",
      response.status,
      payload?.errorCode,
      payload?.details,
    );
  }

  return payload?.data as T;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong. Please try again.";
}

export function getFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) {
    return {};
  }

  const result: Record<string, string> = {};
  for (const detail of error.details) {
    if (detail?.field && detail?.message && !result[detail.field]) {
      result[detail.field] = detail.message;
    }
  }
  return result;
}

export function isNoStoreError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.errorCode === "NO_ASSIGNED_STORE" ||
      error.errorCode === "STORE_ACCESS_DENIED" ||
      error.errorCode === "STORE_NOT_ACTIVE")
  );
}

export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return "Only JPG, PNG, or WebP images are allowed.";
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return "Image must be 5 MB or smaller.";
  }

  return null;
}

export async function uploadManagementImage(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("image", file);
  const data = await apiRequest<{ imageUrl: string }>(
    "/uploads/management/image",
    { method: "POST", formData },
  );
  return data.imageUrl;
}

export async function uploadAvatarImage(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("image", file);
  const data = await apiRequest<{ imageUrl: string }>("/uploads/avatar", {
    method: "POST",
    formData,
  });
  return data.imageUrl;
}
