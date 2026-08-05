import { Instrument_Serif } from "next/font/google";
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
}: {
  children: React.ReactNode;
  transparentNav?: boolean;
  preloadImage?: string;
}) {
  return (
    <div
      className={`pub-page ${instrumentSerif.variable}${transparentNav ? " pub-page-overlay-nav" : ""}`}
    >
      {preloadImage ? (
        <link rel="preload" as="image" href={preloadImage} />
      ) : null}
      <PublicNavbar transparent={transparentNav} />
      <main>{children}</main>
      <PublicFooter />
    </div>
  );
}
