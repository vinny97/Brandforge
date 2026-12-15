import { Instrument_Serif } from "next/font/google";
import { LaunchBanner } from "./launch-banner";
import { PublicNavbar } from "./public-navbar";
import { PublicFooter } from "./public-footer";
import "./public-marketing.css";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-pub-serif",
  display: "swap",
});

export function PublicShell({
  children,
  /** Homepage: transparent nav so hero art sits behind the bar. */
  transparentNav = false,
  /** Optional LCP image to preload (static public path). */
  preloadImage,
  /** Hide the top launch announcement banner (e.g. on /waitlist itself). */
  hideLaunchBanner = false,
}: {
  children: React.ReactNode;
  transparentNav?: boolean;
  preloadImage?: string;
  hideLaunchBanner?: boolean;
}) {
  return (
    <div
      className={`pub-page ${instrumentSerif.variable}${transparentNav ? " pub-page-overlay-nav" : ""}`}
    >
      {preloadImage ? (
        <link rel="preload" as="image" href={preloadImage} />
      ) : null}
      {!hideLaunchBanner ? <LaunchBanner /> : null}
      <div className="relative">
        <PublicNavbar transparent={transparentNav} />
        <main>{children}</main>
      </div>
      <PublicFooter />
    </div>
  );
}
