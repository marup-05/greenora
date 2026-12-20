"use client";

import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

const clientBaseUrl =
  typeof window !== "undefined"
    ? window.location.origin
    : (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
        /\/+$/,
        "",
      );

export const authClient = createAuthClient({
  baseURL: clientBaseUrl,
  basePath: "/api/v1/auth",
  plugins: [
    inferAdditionalFields({
      user: {
        role: {
          type: "string",
          required: false,
        },
        isActive: {
          type: "boolean",
          required: false,
        },
        storeId: {
          type: "string",
          required: false,
        },
      },
    }),
  ],
});
