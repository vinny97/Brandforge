import { Fraunces } from "next/font/google";
import { PublicNavbar } from "./public-navbar";
import { PublicFooter } from "./public-footer";
import "./public-marketing.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-pub-serif",
  display: "swap",
});

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={`pub-page ${fraunces.variable}`}>
      <PublicNavbar />
      <main>{children}</main>
      <PublicFooter />
    </div>
  );
}
