import type { Metadata } from "next";
import { WishlistPageContent } from "@/components/wishlist/wishlist-page";

export const metadata: Metadata = {
  title: "Wishlist",
  description:
    "View your saved favorite groceries, add them to your cart, or remove them from your Greenora wishlist.",
};

export default function WishlistPage() {
  return <WishlistPageContent />;
}
