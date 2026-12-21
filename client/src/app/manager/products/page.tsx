"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { StoreProductsPanel } from "@/components/manager/store-products-panel";
import {
  PageHeader,
  buttonPrimaryClass,
} from "@/components/manager/manager-ui";

export default function ManagerProductsPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Manage the products, pricing and visibility of your assigned store."
        actions={
          <Link
            href="/manager/products/new"
            className={`inline-flex items-center justify-center ${buttonPrimaryClass}`}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add product
          </Link>
        }
      />
      <StoreProductsPanel />
    </div>
  );
}
