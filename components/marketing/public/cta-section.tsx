import { Check } from "lucide-react";
import { HeroWebsiteInput } from "./hero-website-input";
import { FadeInSection } from "./fade-in-section";
import { marketingEvents } from "@/lib/marketing/analytics";

export function CtaSection({
  title,
  body,
  ctaLabel = "Generate my first posts",
  trust = [
    "Free website preview to start",
    "Simple Starter & Growth plans",
    "Approve before publishing",
  ],
  source = "final_cta",
  eventName = marketingEvents.finalCtaClick,
}: {
  title: string;
  body?: string;
  ctaLabel?: string;
  trust?: readonly string[];
  source?: string;
  eventName?: string;
}) {
  return (
    <section className="pub-band pub-band-cream">
      <div className="pub-shell">
        <FadeInSection className="pub-final-cta relative overflow-hidden px-5 py-8 sm:px-12 sm:py-12">
          <div className="relative grid items-center gap-6 sm:gap-8 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <h2 className="pub-serif text-[clamp(1.8rem,6.5vw,3rem)] text-[#392A34]">
                {title}
              </h2>
              {body ? (
                <p className="mt-3 max-w-md text-[15px] leading-6 text-[#74606A] sm:text-base sm:leading-7">
                  {body}
                </p>
              ) : null}
              {trust?.length ? (
                <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 sm:mt-5">
                  {trust.map((item) => (
                    <li
                      key={item}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[#74606A]"
                    >
                      <Check
                        size={15}
                        className="text-[#F36A4A]"
                        aria-hidden="true"
                      />
                      {item}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <HeroWebsiteInput
              variant="cta"
              ctaLabel={ctaLabel}
              source={source}
              eventName={eventName}
              className="w-full"
            />
          </div>
        </FadeInSection>
      </div>
    </section>
  );
}
