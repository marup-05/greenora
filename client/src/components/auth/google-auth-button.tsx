"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { sanitizeRedirectPath } from "@/lib/redirect";

interface GoogleAuthButtonProps {
  redirectTo?: string | null;
  disabled?: boolean;
  label?: string;
}

export function GoogleAuthButton({
  redirectTo,
  disabled = false,
  label = "Continue with Google",
}: GoogleAuthButtonProps) {
  const prefersReducedMotion = useReducedMotion();
  const [pending, setPending] = useState(false);

  const handleGoogleAuth = async () => {
    setPending(true);
    try {
      const callbackPath = sanitizeRedirectPath(redirectTo, "/");
      const callbackURL = `${window.location.origin}${callbackPath}`;
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL,
      });

      if (result.error) {
        toast.error(
          result.error.message ||
            "Google sign-in is currently unavailable. Please use email and password.",
        );
      }
    } catch {
      toast.error(
        "Unable to start Google sign-in. Please check server OAuth configuration.",
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <motion.div
      whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
      transition={{ duration: 0.12 }}
    >
      <Button
        type="button"
        variant="outline"
        disabled={disabled || pending}
        onClick={handleGoogleAuth}
        className="h-11 w-full gap-2.5 rounded-xl border-border bg-background text-sm font-medium text-foreground transition-colors hover:bg-muted"
      >
        {pending ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Connecting to Google...
          </>
        ) : (
          <>
            <svg
              viewBox="0 0 24 24"
              className="size-4.5 shrink-0"
              aria-hidden="true"
            >
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{label}</span>
          </>
        )}
      </Button>
    </motion.div>
  );
}
