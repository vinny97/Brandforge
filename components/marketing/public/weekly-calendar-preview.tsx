import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { FaLinkedin } from "react-icons/fa6";
import { FadeInSection } from "./fade-in-section";
import { StaticImage } from "./static-image";

const icons = {
  instagram: SiInstagram,
  tiktok: SiTiktok,
  x: SiX,
  linkedin: FaLinkedin,
  youtube: SiYoutube,
  facebook: SiFacebook,
} as const;

const colours = {
  instagram: "#E1306C",
  tiktok: "#392A34",
  x: "#392A34",
  linkedin: "#0A66C2",
  youtube: "#FF0033",
  facebook: "#1877F2",
} as const;

export type CalendarDay = {
  day: string;
  time: string;
  platform: keyof typeof icons;
  title: string;
  status: "Scheduled" | "Needs Review" | "Draft";
  image: string;
};

export function WeeklyCalendarPreview({
  days,
}: {
  days: readonly CalendarDay[];
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-[#8a7f76]">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-emerald-500" /> Scheduled
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-amber-500" /> Needs Review
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[#c4b0b8]" /> Draft
        </span>
      </div>

      <div className="pub-stagger mt-6 flex gap-3 overflow-x-auto pb-3 md:grid md:grid-cols-7 md:overflow-visible">
        {days.map((day) => {
          const Icon = icons[day.platform];
          const colour = colours[day.platform];
          return (
            <FadeInSection
              key={day.day + day.title}
              className="pub-card min-w-[150px] flex-1 overflow-hidden md:min-w-0"
            >
              <div className="flex items-center justify-between border-b border-[rgba(70,52,40,0.06)] px-3 py-2.5">
                <span className="text-xs font-bold text-[#392A34]">
                  {day.day}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8a7f76]">
                  <Icon size={10} color={colour} aria-hidden="true" />
                  {day.time}
                </span>
              </div>
              <div className="relative aspect-[4/3] bg-[#f0e7dc]">
                <StaticImage
                  src={day.image}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="160px"
                />
              </div>
              <div className="p-3">
                <p className="line-clamp-3 text-xs font-semibold leading-5 text-[#3d342e]">
                  {day.title}
                </p>
                <span className="mt-2 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  {day.status}
                </span>
              </div>
            </FadeInSection>
          );
        })}
      </div>
    </div>
  );
}
