"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import AppEnhancements from "./AppEnhancements";
import { LocaleProvider, useLocale } from "../lib/localeClient";
import LocalizedDocumentText from "./LocalizedDocumentText";

function SiteChrome({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const pathname = usePathname() ?? "/";
  const [menuOpen, setMenuOpen] = useState(false);
  const workspaces = [
    { href: "/", label: t("today"), matches: (path: string) => path === "/" },
    { href: "/practice", label: t("practice"), matches: (path: string) => ["/practice", "/trainer", "/right-hand"].includes(path) },
    { href: "/song-library", label: t("songs"), matches: (path: string) => ["/songs", "/song-library", "/song-builder"].some((route) => path === route || path.startsWith(`${route}/`)) },
    { href: "/library", label: t("chords"), matches: (path: string) => ["/library", "/chords"].some((route) => path === route || path.startsWith(`${route}/`)) },
    { href: "/tools", label: t("tools"), matches: (path: string) => path === "/tools" || path.startsWith("/tools/") || path === "/about" }
  ];
  const activeWorkspace = workspaces.find((workspace) => workspace.matches(pathname));
  const localLinks = activeWorkspace?.href === "/practice"
    ? [["/practice", t("practice")], ["/trainer", t("trainer")], ["/right-hand", t("rightHand")]]
    : activeWorkspace?.href === "/song-library"
      ? [["/song-library", t("songLibrary")], ["/songs", t("songs")], ["/song-builder", t("songBuilder")]]
      : activeWorkspace?.href === "/library"
        ? [["/library", t("library")], ["/chords", t("chordChart")]]
        : activeWorkspace?.href === "/tools"
          ? [["/tools", t("tools")], ["/about", t("about")]]
          : [];
  return <>
    <header className="site-header">
      <div className="site-header-main">
        <Link href="/" className="brand-link" onClick={() => setMenuOpen(false)}>
          <Image src="/chord-hero-logo.svg" alt="" className="logo" width={64} height={64} priority />
          <span className="brand-copy"><strong className="brand-name">Chord <em>Hero</em></strong><small>Practice Studio</small></span>
        </Link>
        <button className="workspace-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen((open) => !open)}>
          <span aria-hidden="true">☰</span><span>{t("menu")}</span>
        </button>
        <nav className={`site-nav ${menuOpen ? "is-open" : ""}`} id="workspace-navigation" aria-label="Primary navigation">
          {workspaces.map((workspace) => <Link
            href={workspace.href}
            key={workspace.href}
            aria-current={workspace.matches(pathname) ? "page" : undefined}
            onClick={() => setMenuOpen(false)}
          >{workspace.label}</Link>)}
        </nav>
      </div>
      {localLinks.length > 0 ? <nav className="workspace-subnav" aria-label={`${activeWorkspace?.label} workspace`}>
        {localLinks.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>)}
      </nav> : null}
    </header>
    {children}
    <AppEnhancements />
    <LocalizedDocumentText />
    <footer className="site-footer"><strong>{t("license")}</strong> GNU GPL v3.0. You are free to share and adapt this project under the terms of the GPL-3.0 license.</footer>
  </>;
}

export default function LocalizedSiteShell({ children }: { children: ReactNode }) {
  return <LocaleProvider><SiteChrome>{children}</SiteChrome></LocaleProvider>;
}
