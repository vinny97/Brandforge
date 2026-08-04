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
    <section className="relative py-4" aria-label={label}>
      <p className="mb-5 text-center text-xs font-medium tracking-wide text-[#9a8d84]">
        {label}
        <span className="mt-1 block text-[#c4b6ab]">↓</span>
      </p>
      <div className="pub-marquee-wrap">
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
