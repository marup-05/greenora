"use client";

import { useParams } from "next/navigation";
import { ProductForm } from "@/components/manager/product-form";

export default function EditProductPage() {
  const params = useParams<{ id: string | string[] }>();
  const rawId = params?.id;
  const productId = Array.isArray(rawId) ? rawId[0] : rawId;

  return <ProductForm productId={productId} />;
}
