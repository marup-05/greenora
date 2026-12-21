import type { Metadata } from "next";
import { ProductDetails } from "@/components/shop/product-details";

export const metadata: Metadata = {
  title: "Product Details",
  description: "View full grocery product details, pricing, stock, and store information on Greenora.",
};

export default async function ProductDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProductDetails productId={id} />;
}
