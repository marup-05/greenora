import { fromNodeHeaders } from "better-auth/node";
import type { Request } from "express";
import { getAuth } from "../config/auth.js";

export interface OptionalSessionUser {
  id: string;
  role: string;
  isActive: boolean;
}

/**
 * Reads the current Better Auth session without requiring one.
 * Used by public endpoints that expose extra data to administrators.
 */
export async function getOptionalSessionUser(
  req: Request,
): Promise<OptionalSessionUser | null> {
  try {
    const session = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session?.user) {
      return null;
    }

    const rawUser = session.user as Record<string, unknown>;

    return {
      id: session.user.id,
      role: typeof rawUser.role === "string" ? rawUser.role : "CUSTOMER",
      isActive: rawUser.isActive !== false,
    };
  } catch {
    return null;
  }
}
