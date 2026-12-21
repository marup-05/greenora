
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { toNodeHandler } from "better-auth/node";
import mongoose from "mongoose";
import { sendPasswordResetEmail } from "../utils/mailer.js";
import { env } from "./env.js";

export type UserRole = "CUSTOMER" | "MANAGER" | "ADMIN";

const PASSWORD_COMPLEXITY_REGEX = /^(?=.*[a-z])(?=.*[A-Z]).{6,72}$/;

const PROTECTED_USER_FIELDS = ["role", "storeId", "isActive"] as const;

function hasProtectedUserFields(body: unknown): boolean {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return false;
  }

  const record = body as Record<string, unknown>;
  return PROTECTED_USER_FIELDS.some((field) =>
    Object.prototype.hasOwnProperty.call(record, field),
  );
}

function validatePasswordComplexity(password: unknown): void {
  if (
    typeof password !== "string" ||
    !PASSWORD_COMPLEXITY_REGEX.test(password)
  ) {
    throw new APIError("BAD_REQUEST", {
      message:
        "Password must be 6–72 characters and include at least one uppercase and one lowercase letter.",
    });
  }
}

function createAuthInstance() {
  if (!env.betterAuthSecret.trim()) {
    throw new Error("BETTER_AUTH_SECRET is not set in environment variables.");
  }

  if (mongoose.connection.readyState !== 1) {
    throw new Error("MongoDB must be connected before initializing Better Auth.");
  }

  const mongoClient = mongoose.connection.getClient();

  // Explicitly use the Greenora database.
  const db = mongoClient.db("greenora");

  console.log(`[auth] Connected database: ${db.databaseName}`);

  const socialProviders =
    env.googleClientId && env.googleClientSecret
      ? {
          google: {
            clientId: env.googleClientId,
            clientSecret: env.googleClientSecret,
          },
        }
      : undefined;

  return betterAuth({
    basePath: "/api/v1/auth",
    baseURL: env.betterAuthUrl,
    secret: env.betterAuthSecret,
    trustedOrigins: env.trustedOrigins,

    database: mongodbAdapter(db, {
      client: mongoClient,
    }),

    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      minPasswordLength: 6,
      maxPasswordLength: 72,
      resetPasswordTokenExpiresIn: 900,
      sendResetPassword: async ({ user, url }) => {
        await sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          resetUrl: url,
        });
      },
    },

    ...(socialProviders ? { socialProviders } : {}),

    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "CUSTOMER",
          input: true,
        },
        isActive: {
          type: "boolean",
          required: false,
          defaultValue: true,
          input: false,
        },
        storeId: {
          type: "string",
          required: false,
          defaultValue: null,
          input: false,
        },
      },
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email") {
          const body = ctx.body as Record<string, unknown> | undefined;

          validatePasswordComplexity(body?.password);

          if (
            body?.role !== undefined &&
            body.role !== "CUSTOMER" &&
            body.role !== "MANAGER"
          ) {
            throw new APIError("BAD_REQUEST", {
              message: "Invalid registration role.",
            });
          }
        }

        if (ctx.path === "/reset-password") {
          const body = ctx.body as Record<string, unknown> | undefined;
          validatePasswordComplexity(body?.newPassword);
        }

        // Prevent self-service profile updates from changing privileged fields.
        if (ctx.path === "/update-user" && hasProtectedUserFields(ctx.body)) {
          throw new APIError("FORBIDDEN", {
            message:
              "Role, account status, and store assignment can only be changed by an administrator.",
          });
        }
      }),
    },

    databaseHooks: {
      user: {
        update: {
          before: async (data) => {
            if (hasProtectedUserFields(data)) {
              throw new APIError("FORBIDDEN", {
                message:
                  "Role, account status, and store assignment cannot be updated through self-service.",
              });
            }
          },
        },
        create: {
          before: async (user, ctx) => {
            const isOAuthCallback = Boolean(
              ctx?.path?.startsWith("/callback/"),
            );

            const rawRole = (user as Record<string, unknown>).role;

            if (rawRole === "ADMIN") {
              throw new APIError("FORBIDDEN", {
                message: "ADMIN role cannot be assigned during registration.",
              });
            }

            const assignedRole: UserRole =
              !isOAuthCallback && rawRole === "MANAGER"
                ? "MANAGER"
                : "CUSTOMER";

            return {
              data: {
                ...user,
                role: assignedRole,
                isActive: true,
                storeId: null,
              },
            };
          },
        },
      },
    },

    advanced: {
      useSecureCookies: env.nodeEnv === "production",
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: env.nodeEnv === "production",
      },
    },
  });
}

export type GreenoraAuth = ReturnType<typeof createAuthInstance>;

let authInstance: GreenoraAuth | null = null;
let authHandler: ReturnType<typeof toNodeHandler> | null = null;

export function getAuth(): GreenoraAuth {
  if (!authInstance) {
    authInstance = createAuthInstance();
  }
  return authInstance;
}

export function getAuthHandler(): ReturnType<typeof toNodeHandler> {
  if (!authHandler) {
    authHandler = toNodeHandler(getAuth());
  }
  return authHandler;
}
