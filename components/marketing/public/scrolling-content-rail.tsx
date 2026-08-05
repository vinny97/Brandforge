import { ContentCard, type ContentCardData } from "./content-card";

export function ScrollingContentRail({
  items,
  label = "Scroll to explore content ideas",
}: {
  items: readonly ContentCardData[];
  label?: string;
}) {
  const loop = [...items, ...items];

  return (
    <section className="pub-rail-band relative" aria-label={label}>
      <p className="relative z-[1] mb-5 text-center text-xs font-medium tracking-wide text-[#74606A]">
        {label}
        <span className="mt-1 block text-[#c4b0b8]">↓</span>
      </p>
      <div className="pub-marquee-wrap relative z-[1]">
        <div className="pub-marquee-track px-4">
          {loop.map((item, index) => (
            <ContentCard
              key={`${item.platform}-${item.title}-${index}`}
              {...item}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
