import type { ReactNode } from "react";
import { CustomerShell } from "@/components/customer/customer-shell";

export default function CustomerDashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <CustomerShell>{children}</CustomerShell>;
}
