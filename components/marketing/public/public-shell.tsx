import { Fraunces } from "next/font/google";
import { PublicNavbar } from "./public-navbar";
import { PublicFooter } from "./public-footer";
import "./public-marketing.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-pub-serif",
  display: "swap",
});

export function PublicShell({
  children,
  /** Homepage: transparent nav so hero art sits behind the bar. */
  transparentNav = false,
}: {
  children: React.ReactNode;
  transparentNav?: boolean;
}) {
  return (
    <div
      className={`pub-page ${fraunces.variable}${transparentNav ? " pub-page-overlay-nav" : ""}`}
    >
      <PublicNavbar transparent={transparentNav} />
      <main>{children}</main>
      <PublicFooter />
    </div>
  );
}
