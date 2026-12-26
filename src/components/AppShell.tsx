"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Check,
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

export interface AppShellProps {
  title: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}

function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[8px] bg-[#141413] text-[#FAF9F6]"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.58)}
        height={Math.round(size * 0.58)}
        viewBox="0 0 18 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M4 4.25H13.5M4 7.75H13.5M7.25 4.25C9.5 4.25 10.75 5.4 10.75 7.4C10.75 9.5 9.25 10.75 6.75 10.75H4.5L11.5 15"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function AppShell({
  title,
  subtitle,
  rightAction,
  children,
}: AppShellProps) {
  const pathname = usePathname() ?? "/";
  const {
    language,
    setLanguage,
    totalMoneyRescuedInr,
    openLeaksCount,
  } = useChupkeSe();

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
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413]">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex md:flex-col fixed inset-y-0 left-0 z-30 w-[240px] border-r border-[#E6E3DC] bg-[#FAF9F6]">
        {/* Minimalist Brand Header */}
        <div className="px-5 pt-5 pb-4 border-b border-[#E6E3DC]">
          <Link href="/" className="flex items-center gap-2.5 group">
            <BrandMark size={30} />
            <div className="min-w-0">
              <div className="text-[15px] font-semibold tracking-[-0.02em] text-[#141413] leading-tight">
                ChupkeSe
              </div>
              <div className="text-[11px] text-[#8A867D] leading-tight mt-0.5">
                Money-Leak Auditor
              </div>
            </div>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary" className="flex-1 px-3 py-4 overflow-y-auto">
          <div className="px-2.5 pb-2 text-[10px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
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
                    className={`flex items-center justify-between gap-2.5 rounded-[8px] px-2.5 py-2 text-[13.5px] transition-colors border ${
                      active
                        ? "bg-white border-[#E6E3DC] text-[#141413] font-medium shadow-[0_1px_2px_rgba(20,20,19,0.03)]"
                        : "border-transparent text-[#56534D] hover:text-[#141413] hover:bg-[#F3F1EC]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? "text-[#141413]" : "text-[#8A867D]"
                        }`}
                        strokeWidth={1.5}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== null && (
                      <span className="tabular-nums font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-[5px] bg-[#FDF2F0] text-[#C43B2B] border border-[#F5D0CA]">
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
        <div className="p-3 space-y-2.5 border-t border-[#E6E3DC]">
          <div className="rounded-[10px] bg-[#EEF8F4] border border-[#C4E7DB] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-[0.08em] font-medium text-[#0E7A5F]">
                {getUiText(language, "kpiMoneyRescued")}
              </span>
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#0E7A5F]"
                aria-hidden="true"
              />
            </div>
            <div className="mt-1 font-mono tabular-nums text-[19px] font-semibold tracking-[-0.02em] text-[#0E7A5F]">
              {formatINR(totalMoneyRescuedInr)}
            </div>
            <div className="text-[11px] text-[#0E7A5F]/80 mt-0.5">
              Leaks plugged &amp; urges skipped
            </div>
          </div>

          <div className="rounded-[8px] bg-[#F3F1EC] border border-[#E6E3DC] px-2.5 py-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
                {getUiText(language, "poweredBySarvam")}
              </span>
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#2E3A8C]"
                aria-hidden="true"
              />
            </div>
            <p className="mt-1 text-[11px] leading-[1.45] text-[#56534D]">
              Prism · 105B · Doc AI · Bulbul · Saaras · Dictate · Mayura
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="md:pl-[240px] min-h-screen flex flex-col">
        {/* Sticky Top Header Bar */}
        <header className="sticky top-0 z-20 bg-[#FAF9F6]/95 backdrop-blur-xs border-b border-[#E6E3DC]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            {/* Page Title */}
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/"
                className="md:hidden shrink-0"
                aria-label="ChupkeSe Home"
              >
                <BrandMark size={28} />
              </Link>
              <div className="min-w-0">
                <h1 className="text-[16px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#141413] truncate leading-tight">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden sm:block text-[12px] text-[#8A867D] truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            {/* Right Controls: 10-Language Selector + Action */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative" ref={langMenuRef}>
                <button
                  type="button"
                  onClick={() => setLangMenuOpen((prev) => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={langMenuOpen}
                  aria-label="Select interface language"
                  className="h-9 px-2.5 sm:px-3 rounded-[8px] bg-white border border-[#E6E3DC] hover:border-[#D3CFC5] text-[13px] text-[#141413] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Languages
                    className="h-3.5 w-3.5 text-[#56534D]"
                    strokeWidth={1.5}
                  />
                  <span className="font-medium leading-none">
                    {currentLang.nativeName}
                  </span>
                  <span className="hidden lg:inline text-[11px] font-mono text-[#8A867D]">
                    {currentLang.shortLabel}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#8A867D] transition-transform ${
                      langMenuOpen ? "rotate-180" : ""
                    }`}
                    strokeWidth={1.5}
                  />
                </button>

                {langMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Indian Languages"
                    className="absolute right-0 mt-1.5 w-56 rounded-[10px] bg-white border border-[#E6E3DC] shadow-[0_8px_24px_rgba(20,20,19,0.08)] py-1.5 z-50 max-h-80 overflow-y-auto"
                  >
                    <div className="px-3 py-1 text-[10px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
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
                              ? "bg-[#F3F1EC] text-[#141413] font-medium"
                              : "text-[#56534D] hover:bg-[#FAF9F6] hover:text-[#141413]"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-6 text-center font-mono text-[11px] text-[#8A867D] bg-[#FAF9F6] border border-[#E6E3DC] rounded-[4px] py-0.5 shrink-0">
                              {lang.shortLabel}
                            </span>
                            <span className="truncate">
                              <span className="text-[#141413]">
                                {lang.nativeName}
                              </span>{" "}
                              <span className="text-[11.5px] text-[#8A867D]">
                                {lang.name}
                              </span>
                            </span>
                          </span>
                          {selected && (
                            <Check
                              className="h-3.5 w-3.5 text-[#141413] shrink-0"
                              strokeWidth={1.75}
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
                  className="h-9 px-3 sm:px-3.5 rounded-[8px] bg-[#141413] hover:bg-[#2A2927] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <ScanLine className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{getUiText(language, "ctaScanBill")}</span>
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Sticky Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E6E3DC] pb-safe"
      >
        <div className="grid grid-cols-4 px-2 pt-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-[8px] transition-colors ${
                  active
                    ? "text-[#141413] font-medium bg-[#F3F1EC]"
                    : "text-[#8A867D] hover:text-[#141413]"
                }`}
              >
                <span className="relative">
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                  {item.badge !== null && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#C43B2B] text-white font-mono tabular-nums text-[10px] leading-4 text-center">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="text-[11px] leading-none truncate max-w-[76px]">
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
