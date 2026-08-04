import Image from "next/image";
import { FadeInSection } from "./fade-in-section";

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
        <span className="grid size-11 place-items-center rounded-2xl bg-[rgba(232,93,59,0.1)] text-sm font-bold text-[#e85d3b]">
          {number}
        </span>
      </div>
      <h3 className="mt-5 text-xl font-semibold tracking-[-0.03em] text-[#2a211c]">
        {title}
      </h3>
      <p className="mt-2 flex-1 text-sm leading-6 text-[#6f625a]">{body}</p>
      {image ? (
        <div className="relative mt-5 aspect-[16/10] overflow-hidden rounded-xl bg-[#f3ebe1]">
          <Image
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
