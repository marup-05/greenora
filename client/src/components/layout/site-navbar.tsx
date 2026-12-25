"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useCart } from "@/components/cart/cart-provider";
import { useWishlist } from "@/components/wishlist/wishlist-provider";
import { Navbar, type NavbarUser } from "@/components/layout/navbar";
import { authClient } from "@/lib/auth-client";
import { normalizeUserRole } from "@/lib/redirect";

export function SiteNavbar() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { totalItems } = useCart();
  const { totalItems: wishlistCount } = useWishlist();

  const navbarUser: NavbarUser | null = session?.user
    ? {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        role: normalizeUserRole(
          (session.user as Record<string, unknown>).role,
        ),
        image: session.user.image ?? null,
      }
    : null;

  const handleLogout = async () => {
    const result = await authClient.signOut();
    if (result.error) {
      toast.error(result.error.message || "Failed to sign out");
      return;
    }

    toast.success("Signed out");
    router.push("/login");
    router.refresh();
  };

  return (
    <Navbar
      user={navbarUser}
      cartCount={totalItems}
      wishlistCount={wishlistCount}
      onLogout={handleLogout}
    />
  );
}
