import { HeroSection } from "@/components/home/hero-section";
import { FeaturedProductsSection } from "@/components/home/featured-products-section";
import { SpecialOffersSection } from "@/components/home/special-offers-section";
import { WhyChooseSection } from "@/components/home/why-choose-section";
import { HowItWorksSection } from "@/components/home/how-it-works-section";
import { FreshnessCtaSection } from "@/components/home/freshness-cta-section";

export default function Home() {
  return (
    <main>
      <HeroSection />
      <FeaturedProductsSection />
      <SpecialOffersSection />
      <WhyChooseSection />
      <HowItWorksSection />
      <FreshnessCtaSection />
    </main>
  );
}
