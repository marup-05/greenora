import type { NavbarUserRole } from "@/components/layout/navbar";

const AUTH_PATHS = new Set([
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
]);

export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = "/",
): string {
  if (!raw) return fallback;

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return fallback;
  }

  const trimmed = decoded.trim();
  if (
    !trimmed ||
    trimmed.length > 512 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(trimmed) ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
  ) {
    return fallback;
  }

  const pathname = trimmed.split("?")[0]?.split("#")[0] ?? "";
  if (AUTH_PATHS.has(pathname)) {
    return fallback;
  }

  return trimmed;
}

export function normalizeUserRole(role: unknown): NavbarUserRole {
  if (role === "ADMIN" || role === "MANAGER" || role === "CUSTOMER") {
    return role;
  }
  return "CUSTOMER";
}

export function getRoleHome(role: NavbarUserRole): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "MANAGER":
      return "/manager";
    case "CUSTOMER":
    default:
      return "/";
  }
}
