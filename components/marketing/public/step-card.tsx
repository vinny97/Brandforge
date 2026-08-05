import { FadeInSection } from "./fade-in-section";
import { StaticImage } from "./static-image";

export function StepCard({
  number,
  title,
  body,
  image,
  imageAlt,
}: {
  number: string;
  title: string;
  body: string;
  image?: string;
  imageAlt?: string;
}) {
  return (
    <FadeInSection className="pub-card flex h-full flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-[rgba(243,106,74,0.12)] text-sm font-bold text-[#F36A4A]">
          {number}
        </span>
      </div>
      <h3 className="mt-5 text-xl font-semibold tracking-[-0.03em] text-[#392A34]">
        {title}
      </h3>
      <p className="mt-2 flex-1 text-sm leading-6 text-[#74606A]">{body}</p>
      {image ? (
        <div className="relative mt-5 aspect-[16/10] overflow-hidden rounded-xl bg-[#f3ebe1]">
          <StaticImage
            src={image}
            alt={imageAlt ?? ""}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 33vw"
          />
        </div>
      ) : null}
    </FadeInSection>
  );
}
