import "./globals.css";
import "./workspace.css";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import LocalizedSiteShell from "../components/LocalizedSiteShell";

const appearanceBootstrap = `(()=>{try{const preference=localStorage.getItem("chord-hero:appearance:v1");const dark=preference==="dark"||(preference!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);const root=document.documentElement;root.dataset.theme=dark?"dark":"light";root.style.colorScheme=dark?"dark":"light"}catch{document.documentElement.dataset.theme=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}})();`;

export const metadata: Metadata = {
  title: "Chord Hero",
  description: "Focused guitar chord practice tools for fast changes, songs, and voicing study.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Chord Hero", statusBarStyle: "default" }
};

export const viewport: Viewport = {
  themeColor: "#1f7a74"
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
      <html lang="en" suppressHydrationWarning>
        <head>
          <Script id="appearance-bootstrap" strategy="beforeInteractive">{appearanceBootstrap}</Script>
        </head>
        <body>
          <LocalizedSiteShell>{children}</LocalizedSiteShell>
      </body>
    </html>
  );
}
