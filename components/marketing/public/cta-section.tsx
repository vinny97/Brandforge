import { Check } from "lucide-react";
import { HeroWebsiteInput } from "./hero-website-input";
import { FadeInSection } from "./fade-in-section";
import { marketingEvents } from "@/lib/marketing/analytics";

export function CtaSection({
  title,
  body,
  ctaLabel = "Start Free Trial",
  trust = [
    "No credit card required to start",
    "3-day trial on paid plans",
    "Cancel anytime",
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
    <section className="relative py-16 sm:py-20">
      <div className="pub-shell">
        <FadeInSection className="relative overflow-hidden rounded-[2rem] border border-[rgba(70,52,40,0.08)] bg-gradient-to-br from-[#fff9f3] via-[#fdeedf] to-[#f7d8c2] px-6 py-12 shadow-[0_30px_80px_rgba(90,50,30,0.08)] sm:px-12">
          <div
            className="pointer-events-none absolute -right-10 bottom-0 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(232,93,59,0.18),transparent_70%)]"
            aria-hidden="true"
          />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <h2 className="pub-serif text-[clamp(2rem,4vw,3rem)] text-[#2a211c]">
                {title}
              </h2>
              {body ? (
                <p className="mt-3 max-w-md text-base leading-7 text-[#6f625a]">
                  {body}
                </p>
              ) : null}
              {trust?.length ? (
                <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2">
                  {trust.map((item) => (
                    <li
                      key={item}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5c524b]"
                    >
                      <Check
                        size={15}
                        className="text-[#e85d3b]"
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
