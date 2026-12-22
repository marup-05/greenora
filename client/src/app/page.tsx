import { HeroSection } from "@/components/home/hero-section";
import { FeaturedProductsSection } from "@/components/home/featured-products-section";
import { SpecialOffersSection } from "@/components/home/special-offers-section";

export default function Home() {
  return (
    <main>
      <HeroSection />
      <FeaturedProductsSection />
      <SpecialOffersSection />
    </main>
  );
}
