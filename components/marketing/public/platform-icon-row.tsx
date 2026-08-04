import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { FaLinkedin } from "react-icons/fa6";

const icons = [
  { label: "Instagram", Icon: SiInstagram, colour: "#E1306C" },
  { label: "TikTok", Icon: SiTiktok, colour: "#111111" },
  { label: "X", Icon: SiX, colour: "#111111" },
  { label: "LinkedIn", Icon: FaLinkedin, colour: "#0A66C2" },
  { label: "YouTube", Icon: SiYoutube, colour: "#FF0033" },
  { label: "Facebook", Icon: SiFacebook, colour: "#1877F2" },
] as const;

export function PlatformIconRow({
  label = "Works with",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`.trim()}>
      <span className="text-sm font-medium text-[#7a6f66]">{label}</span>
      <ul className="flex flex-wrap items-center gap-2">
        {icons.map(({ label: name, Icon, colour }) => (
          <li
            key={name}
            title={name}
            className="grid size-9 place-items-center rounded-full border border-[rgba(70,52,40,0.1)] bg-white/80 shadow-[0_6px_16px_rgba(90,50,30,0.06)]"
          >
            <Icon size={15} color={colour} aria-label={name} />
          </li>
        ))}
      </ul>
    </div>
  );
}
