import { fromNodeHeaders } from "better-auth/node";
import type { NextFunction, Request, Response } from "express";
import { getAuth, type UserRole } from "../config/auth.js";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role: UserRole;
  isActive: boolean;
  storeId: string | null;
}

export interface AuthContext {
  user: AuthenticatedUser;
  session: {
    id: string;
    userId: string;
    expiresAt: Date;
  };
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

const VALID_ROLES = new Set<UserRole>(["CUSTOMER", "MANAGER", "ADMIN"]);

function normalizeRole(value: unknown): UserRole {
  if (typeof value === "string" && VALID_ROLES.has(value as UserRole)) {
    return value as UserRole;
  }
  return "CUSTOMER";
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session || !session.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
        errorCode: "UNAUTHORIZED",
      });
      return;
    }

    const rawUser = session.user as Record<string, unknown>;
    const isActive = rawUser.isActive !== false;

    if (!isActive) {
      res.status(403).json({
        success: false,
        message: "Your account has been deactivated",
        errorCode: "ACCOUNT_DISABLED",
      });
      return;
    }

    req.auth = {
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
        role: normalizeRole(rawUser.role),
        isActive,
        storeId:
          typeof rawUser.storeId === "string" && rawUser.storeId.trim()
            ? rawUser.storeId
            : null,
      },
      session: {
        id: session.session.id,
        userId: session.session.userId,
        expiresAt: session.session.expiresAt,
      },
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
        errorCode: "UNAUTHORIZED",
      });
      return;
    }

    if (!allowedRoles.includes(req.auth.user.role)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action",
        errorCode: "FORBIDDEN",
      });
      return;
    }

    next();
  };
}

export function requireManagerStore(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.auth) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
      errorCode: "UNAUTHORIZED",
    });
    return;
  }

  if (req.auth.user.role !== "MANAGER" || !req.auth.user.storeId) {
    res.status(403).json({
      success: false,
      message: "An assigned store is required for manager access",
      errorCode: "NO_ASSIGNED_STORE",
    });
    return;
  }

  next();
}
