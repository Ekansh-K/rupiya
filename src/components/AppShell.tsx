"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Check,
  ChevronDown,
  Languages,
  LayoutGrid,
  ScanLine,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useChupkeSe } from "@/lib/store";
import { getUiText } from "@/lib/i18n";
import { formatINR } from "@/lib/finance";
import { SUPPORTED_LANGUAGES, type IndianLanguageCode } from "@/types/chupkese";
import { RecoveryDrawer } from "@/components/RecoveryDrawer";
import { RupiyaLogo } from "@/components/RupiyaLogo";

export interface AppShellProps {
  title: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({
  title,
  subtitle,
  rightAction,
  children,
}: AppShellProps) {
  const pathname = usePathname() ?? "/";
  const { language, setLanguage, totalMoneyRescuedInr, openLeaksCount } =
    useChupkeSe();

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const currentLang =
    SUPPORTED_LANGUAGES.find((item) => item.code === language) ??
    SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    if (!langMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        langMenuRef.current &&
        !langMenuRef.current.contains(event.target as Node)
      ) {
        setLangMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLangMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [langMenuOpen]);

  const navItems = [
    {
      href: "/",
      label: getUiText(language, "navOverview"),
      mobileLabel: getUiText(language, "navOverview"),
      icon: LayoutGrid,
      badge: openLeaksCount > 0 ? openLeaksCount : null,
    },
    {
      href: "/xray",
      label: getUiText(language, "navXray"),
      mobileLabel: "X-Ray",
      icon: ScanLine,
      badge: null,
    },
    {
      href: "/firewall",
      label: getUiText(language, "navFirewall"),
      mobileLabel: "Firewall",
      icon: ShieldAlert,
      badge: null,
    },
    {
      href: "/family",
      label: getUiText(language, "navFamily"),
      mobileLabel: "Family",
      icon: Users,
      badge: null,
    },
  ];

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleSelectLanguage = (code: IndianLanguageCode) => {
    setLanguage(code);
    setLangMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F4F2EC] text-[#16221B]">
      {/* Desktop Deep Obsidian Pine Left Navigation Rail */}
      <aside className="hidden md:flex md:flex-col fixed inset-y-0 left-0 z-30 w-[248px] border-r border-[#22352B] bg-[#16221B] text-[#DAD7CD]">
        {/* Rupiya Brand Header */}
        <div className="px-5 pt-5 pb-4 border-b border-[#22352B]">
          <Link href="/" className="flex items-center gap-3 group">
            <RupiyaLogo
              variant="crest"
              size={34}
              className="shrink-0 ring-1 ring-[#344E41] rounded-[9px]"
            />
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5 leading-none">
                <span className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#F4F2EC]">
                  Rupiya
                </span>
                <span className="font-devanagari text-[14px] font-medium text-[#A3B18A]">
                  रुपया
                </span>
              </div>
              <div className="text-[11px] text-[#A3B18A]/75 leading-tight mt-1">
                Active Money-Leak Auditor
              </div>
            </div>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary" className="flex-1 px-3 py-4 overflow-y-auto">
          <div className="px-2.5 pb-2 text-[10px] uppercase tracking-[0.1em] font-medium text-[#A3B18A]/65">
            Audit Workspace
          </div>
          <ul className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex items-center justify-between gap-2.5 rounded-[10px] px-3 py-2.5 text-[13.5px] transition-colors border ${
                      active
                        ? "bg-[#22352B] border-[#344E41] text-[#F4F2EC] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
                        : "border-transparent text-[#DAD7CD]/80 hover:text-[#F4F2EC] hover:bg-[#22352B]/55"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? "text-[#A3B18A]" : "text-[#A3B18A]/65"
                        }`}
                        strokeWidth={1.6}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== null && (
                      <span className="tabular-nums font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-[6px] bg-[#B33A2A]/25 text-[#F6B4AA] border border-[#B33A2A]/50">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom Rail: Money Rescued + Sarvam AI Stack */}
        <div className="p-3.5 space-y-2.5 border-t border-[#22352B]">
          <div className="rounded-[12px] bg-[#22352B] border border-[#344E41] px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-[0.09em] font-medium text-[#A3B18A]">
                {getUiText(language, "kpiMoneyRescued")}
              </span>
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#588157]"
                aria-hidden="true"
              />
            </div>
            <div className="mt-1 font-display tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[#F4F2EC] leading-tight">
              {formatINR(totalMoneyRescuedInr)}
            </div>
            <div className="text-[11px] text-[#DAD7CD]/70 mt-0.5">
              Leaks plugged &amp; urges skipped
            </div>
          </div>

          <div className="rounded-[10px] bg-[#1C2C24] border border-[#2B4035] px-3 py-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] uppercase tracking-[0.09em] font-medium text-[#A3B18A]/85">
                {getUiText(language, "poweredBySarvam")}
              </span>
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#A3B18A]"
                aria-hidden="true"
              />
            </div>
            <p className="mt-1 text-[11px] leading-[1.45] text-[#DAD7CD]/70">
              Prism · 105B · Doc AI · Bulbul · Saaras · Dictate · Mayura
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="md:pl-[248px] min-h-screen flex flex-col">
        {/* Sticky Top Header Bar (Mobile-First Brand Bar + Desktop Page Header) */}
        <header className="sticky top-0 z-20 bg-[#F4F2EC]/95 backdrop-blur-xs border-b border-[#D8D5CA]">
          <div className="max-w-[1280px] mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2.5">
            {/* Left: Mobile Rupiya Crest + Wordmark / Desktop Page Title */}
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/"
                className="md:hidden flex items-center gap-2 min-w-0 shrink-0"
                aria-label="Rupiya Home"
              >
                <RupiyaLogo variant="crest" size={28} className="shrink-0" />
                <span className="flex items-baseline gap-1.5 whitespace-nowrap">
                  <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[#16221B] leading-none">
                    Rupiya
                  </span>
                  <span className="font-devanagari text-[13px] font-medium text-[#588157] leading-none">
                    रुपया
                  </span>
                </span>
              </Link>

              <div className="hidden md:block min-w-0">
                <h1 className="font-display text-[20px] font-semibold tracking-[-0.02em] text-[#16221B] truncate leading-tight">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-[12px] text-[#68756A] truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            {/* Right Controls: Native 11-Language Switcher + Quick Scan */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="relative" ref={langMenuRef}>
                <button
                  type="button"
                  onClick={() => setLangMenuOpen((prev) => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={langMenuOpen}
                  aria-label="Select interface language"
                  className="h-9 px-2 sm:px-3 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] text-[12.5px] sm:text-[13px] text-[#16221B] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Languages
                    className="h-3.5 w-3.5 text-[#3A5A40] shrink-0"
                    strokeWidth={1.6}
                  />
                  <span className="font-medium leading-none max-w-[74px] sm:max-w-none truncate">
                    {currentLang.nativeName}
                  </span>
                  <span className="hidden lg:inline text-[11px] font-mono text-[#68756A]">
                    {currentLang.shortLabel}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#68756A] transition-transform shrink-0 ${
                      langMenuOpen ? "rotate-180" : ""
                    }`}
                    strokeWidth={1.6}
                  />
                </button>

                {langMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Indian Languages"
                    className="absolute right-0 mt-1.5 w-56 rounded-[12px] bg-[#FDFCF9] border border-[#D8D5CA] shadow-[0_12px_32px_rgba(22,34,27,0.12)] py-1.5 z-50 max-h-80 overflow-y-auto"
                  >
                    <div className="px-3 py-1.5 text-[10px] uppercase tracking-[0.09em] font-medium text-[#68756A]">
                      11 Indian Languages · Sarvam
                    </div>
                    {SUPPORTED_LANGUAGES.map((lang) => {
                      const selected = lang.code === language;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => handleSelectLanguage(lang.code)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-[13px] transition-colors cursor-pointer ${
                            selected
                              ? "bg-[#E9E6DD] text-[#16221B] font-medium"
                              : "text-[#3F4F45] hover:bg-[#F4F2EC] hover:text-[#16221B]"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-6 text-center font-mono text-[11px] text-[#68756A] bg-[#F4F2EC] border border-[#D8D5CA] rounded-[5px] py-0.5 shrink-0">
                              {lang.shortLabel}
                            </span>
                            <span className="truncate">
                              <span className="text-[#16221B]">
                                {lang.nativeName}
                              </span>{" "}
                              <span className="text-[11.5px] text-[#68756A]">
                                {lang.name}
                              </span>
                            </span>
                          </span>
                          {selected && (
                            <Check
                              className="h-3.5 w-3.5 text-[#3A5A40] shrink-0"
                              strokeWidth={2}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {rightAction !== undefined ? (
                rightAction
              ) : (
                <Link
                  href="/xray"
                  aria-label={getUiText(language, "ctaScanBill")}
                  className="h-9 w-9 sm:w-auto sm:px-3.5 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                >
                  <ScanLine className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.7} />
                  <span className="hidden sm:inline">
                    {getUiText(language, "ctaScanBill")}
                  </span>
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 md:pb-10">
          {/* Mobile Page Heading (keeps top bar spacious & zero-wrap at 360px) */}
          <div className="md:hidden mb-4 flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[#16221B] leading-tight">
                {title}
              </h1>
              {subtitle && (
                <p className="text-[12.5px] text-[#68756A] mt-0.5 leading-snug">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {children}
        </main>
      </div>

      {/* Mobile Docked Deep Obsidian Pine Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#16221B] border-t border-[#344E41] shadow-[0_-6px_24px_rgba(22,34,27,0.2)] pb-safe"
      >
        <div className="grid grid-cols-4 gap-1 px-2 pt-1.5 min-h-[60px] items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-[10px] border transition-colors ${
                  active
                    ? "bg-[#22352B] border-[#344E41] text-[#A3B18A] font-medium"
                    : "border-transparent text-[#DAD7CD]/75 hover:text-[#F4F2EC]"
                }`}
              >
                <span className="relative">
                  <Icon
                    className={`h-[19px] w-[19px] ${
                      active ? "text-[#A3B18A]" : "text-[#DAD7CD]/75"
                    }`}
                    strokeWidth={active ? 1.8 : 1.5}
                  />
                  {item.badge !== null && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B33A2A] text-[#FDFCF9] font-mono tabular-nums text-[10px] leading-4 text-center">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[10.5px] leading-none truncate max-w-[78px] ${
                    active ? "text-[#F4F2EC]" : "text-[#DAD7CD]/75"
                  }`}
                >
                  {item.mobileLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Global Vasooli Recovery Drawer */}
      <RecoveryDrawer />
    </div>
  );
}
