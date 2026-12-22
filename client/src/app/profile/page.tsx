import type { Metadata } from "next";
import { SharedProfilePage } from "@/components/profile/shared-profile-page";

export const metadata: Metadata = {
  title: "Profile",
  description: "Manage your Greenora account details and profile photo.",
};

export default function ProfilePage() {
  return <SharedProfilePage />;
}
