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
  { label: "TikTok", Icon: SiTiktok, colour: "#392A34" },
  { label: "X", Icon: SiX, colour: "#392A34" },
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
      <span className="text-sm font-medium text-[#74606A]">{label}</span>
      <ul className="flex flex-wrap items-center gap-2">
        {icons.map(({ label: name, Icon, colour }) => (
          <li
            key={name}
            title={name}
            className="grid size-9 place-items-center rounded-full border border-[rgba(106,75,88,0.12)] bg-[rgba(255,252,248,0.85)] shadow-[0_6px_16px_rgba(89,55,70,0.08)]"
          >
            <Icon size={15} color={colour} aria-label={name} />
          </li>
        ))}
      </ul>
    </div>
  );
}
