import type { Metadata } from "next";
import { CartPageContent } from "@/components/cart/cart-page";

export const metadata: Metadata = {
  title: "Cart",
  description: "Review your selected groceries, update quantities, and manage your Greenora cart.",
};

export default function CartPage() {
  return <CartPageContent />;
}
