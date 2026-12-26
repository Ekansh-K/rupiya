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

export function AppShell({ title, rightAction, children }: AppShellProps) {
  const pathname = usePathname() ?? "/";
  const { language, setLanguage, totalMoneyRescuedInr, openLeaksCount } =
    useChupkeSe();

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const isEn = language === "en-IN";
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
      label: isEn ? "Overview" : getUiText(language, "navOverview"),
      mobileLabel: isEn ? "Home" : getUiText(language, "navOverview"),
      icon: LayoutGrid,
      badge: openLeaksCount > 0 ? openLeaksCount : null,
    },
    {
      href: "/xray",
      label: isEn ? "X-Ray" : getUiText(language, "navXray"),
      mobileLabel: isEn ? "X-Ray" : getUiText(language, "navXray"),
      icon: ScanLine,
      badge: null,
    },
    {
      href: "/firewall",
      label: isEn ? "Firewall" : getUiText(language, "navFirewall"),
      mobileLabel: isEn ? "Firewall" : getUiText(language, "navFirewall"),
      icon: ShieldAlert,
      badge: null,
    },
    {
      href: "/family",
      label: isEn ? "Family" : getUiText(language, "navFamily"),
      mobileLabel: isEn ? "Family" : getUiText(language, "navFamily"),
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

  const scanLabel = isEn ? "Scan" : getUiText(language, "ctaScanShort");

  return (
    <div className="min-h-screen bg-[#F4F2EC] text-[#16221B]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col fixed inset-y-0 left-0 z-30 w-[228px] border-r border-[#22352B] bg-[#16221B] text-[#DAD7CD]">
        <div className="px-5 h-16 flex items-center border-b border-[#22352B]">
          <Link href="/" className="flex items-center gap-2.5">
            <RupiyaLogo
              variant="crest"
              size={30}
              className="shrink-0 ring-1 ring-[#344E41] rounded-[8px]"
            />
            <span className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#F4F2EC] leading-none">
              Rupiya
            </span>
          </Link>
        </div>

        <nav aria-label="Primary" className="flex-1 px-3 py-4 overflow-y-auto">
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
                        ? "bg-[#22352B] border-[#344E41] text-[#F4F2EC] font-medium"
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
                      <span className="tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-[6px] bg-[#B33A2A]/25 text-[#F6B4AA] border border-[#B33A2A]/50">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="p-3.5 border-t border-[#22352B]">
          <div className="rounded-[12px] bg-[#22352B] border border-[#344E41] px-3.5 py-3">
            <div className="text-[11px] font-medium text-[#A3B18A]">
              {isEn ? "Rescued" : getUiText(language, "kpiMoneyRescued")}
            </div>
            <div className="mt-1 tabular-nums text-[20px] font-semibold tracking-[-0.02em] text-[#F4F2EC] leading-tight">
              {formatINR(totalMoneyRescuedInr)}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="md:pl-[228px] min-h-screen flex flex-col">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 bg-[#F4F2EC]/95 backdrop-blur-xs border-b border-[#D8D5CA]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/"
                className="md:hidden flex items-center gap-2 shrink-0"
                aria-label="Rupiya"
              >
                <RupiyaLogo variant="crest" size={26} className="shrink-0" />
                <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[#16221B] leading-none">
                  Rupiya
                </span>
              </Link>

              <h1 className="hidden md:block font-display text-[21px] font-semibold tracking-[-0.02em] text-[#16221B] truncate leading-tight">
                {title}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative" ref={langMenuRef}>
                <button
                  type="button"
                  onClick={() => setLangMenuOpen((prev) => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={langMenuOpen}
                  aria-label="Select language"
                  className="h-9 px-2.5 sm:px-3 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] text-[13px] text-[#16221B] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Languages
                    className="h-3.5 w-3.5 text-[#3A5A40] shrink-0"
                    strokeWidth={1.6}
                  />
                  <span className="font-medium leading-none max-w-[78px] sm:max-w-none truncate">
                    {currentLang.nativeName}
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
                    aria-label="Languages"
                    className="absolute right-0 mt-1.5 w-48 rounded-[12px] bg-[#FDFCF9] border border-[#D8D5CA] shadow-[0_12px_32px_rgba(22,34,27,0.12)] py-1 z-50 max-h-72 overflow-y-auto"
                  >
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
                          <span className="truncate">
                            <span className="text-[#16221B]">
                              {lang.nativeName}
                            </span>
                            {lang.code !== "en-IN" && (
                              <span className="ml-1.5 text-[11.5px] text-[#68756A]">
                                {lang.name}
                              </span>
                            )}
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
                  aria-label={scanLabel}
                  className="h-9 w-9 sm:w-auto sm:px-3.5 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                >
                  <ScanLine
                    className="h-4 w-4 sm:h-3.5 sm:w-3.5"
                    strokeWidth={1.7}
                  />
                  <span className="hidden sm:inline">{scanLabel}</span>
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-24 md:pb-10">
          <h1 className="md:hidden mb-4 font-display text-[22px] font-semibold tracking-[-0.02em] text-[#16221B] leading-tight">
            {title}
          </h1>

          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#16221B] border-t border-[#344E41] pb-safe"
      >
        <div className="grid grid-cols-4 gap-1 px-2 pt-1.5 min-h-[58px] items-center">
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
                    className={`h-[18px] w-[18px] ${
                      active ? "text-[#A3B18A]" : "text-[#DAD7CD]/75"
                    }`}
                    strokeWidth={active ? 1.8 : 1.5}
                  />
                  {item.badge !== null && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B33A2A] text-[#FDFCF9] tabular-nums text-[10px] font-medium leading-4 text-center">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[10.5px] leading-none truncate max-w-[76px] ${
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

      {/* Global Recovery Drawer */}
      <RecoveryDrawer />
    </div>
  );
}
