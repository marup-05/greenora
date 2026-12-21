import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ManagerShell } from "@/components/manager/manager-shell";

export const metadata: Metadata = {
  title: "Manager Dashboard",
  description:
    "Manage your Greenora store, products, inventory and customer orders.",
};

export default function ManagerLayout({ children }: { children: ReactNode }) {
  return <ManagerShell>{children}</ManagerShell>;
}
