"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Languages,
  LayoutGrid,
  Plus,
  ScanLine,
  ShieldAlert,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useChupkeSe } from "@/lib/store";
import { getUiText } from "@/lib/i18n";
import { formatINR } from "@/lib/finance";
import { SUPPORTED_LANGUAGES, type IndianLanguageCode } from "@/types/chupkese";
import { RecoveryDrawer } from "@/components/RecoveryDrawer";
import { RupiyaLogo } from "@/components/RupiyaLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

export interface AppShellProps {
  title: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}

const SPRING_PILL = { type: "spring", stiffness: 440, damping: 32 } as const;

export function AppShell({ title, rightAction, children }: AppShellProps) {
  const pathname = usePathname() ?? "/";
  const { language, setLanguage, totalMoneyRescuedInr, openLeaksCount } =
    useChupkeSe();

  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const isEn = language === "en-IN";

  useEffect(() => {
    if (!quickMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuickMenuOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [quickMenuOpen]);

  const navItems = [
    {
      href: "/",
      label: isEn ? "Overview" : getUiText(language, "navOverview"),
      mobileLabel: isEn ? "Home" : getUiText(language, "navOverview"),
      icon: LayoutGrid,
      hasDot: openLeaksCount > 0,
    },
    {
      href: "/xray",
      label: isEn ? "X-Ray" : getUiText(language, "navXray"),
      mobileLabel: isEn ? "X-Ray" : getUiText(language, "navXray"),
      icon: ScanLine,
      hasDot: false,
    },
    {
      href: "/firewall",
      label: isEn ? "Firewall" : getUiText(language, "navFirewall"),
      mobileLabel: isEn ? "Firewall" : getUiText(language, "navFirewall"),
      icon: ShieldAlert,
      hasDot: false,
    },
    {
      href: "/family",
      label: isEn ? "Family" : getUiText(language, "navFamily"),
      mobileLabel: isEn ? "Family" : getUiText(language, "navFamily"),
      icon: Users,
      hasDot: false,
    },
  ];

  const quickActions = [
    {
      href: "/xray",
      label: isEn ? "Scan Bill" : getUiText(language, "ctaScanShort"),
      icon: ScanLine,
    },
    {
      href: "/firewall",
      label: isEn ? "Check Spend" : getUiText(language, "navFirewall"),
      icon: ShieldAlert,
    },
    {
      href: "/family",
      label: isEn ? "Family Note" : getUiText(language, "navFamily"),
      icon: Users,
    },
  ];

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLanguageChange = (
    event: React.ChangeEvent<HTMLSelectElement>
  ) => {
    setLanguage(event.target.value as IndianLanguageCode);
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors">
      {/* Desktop Top Header — Centered Floating Matte-Pine Pill Dock */}
      <header className="hidden md:block sticky top-0 z-30 bg-[var(--bg-canvas)]/85 backdrop-blur-md border-b border-[var(--border-hairline)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] gap-3">
          {/* Brand Left */}
          <div className="flex items-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 group focus:outline-none"
            >
              <RupiyaLogo
                variant="crest"
                size={30}
                className="shrink-0 rounded-[8px] ring-1 ring-[var(--border-strong)]/60 transition-transform group-hover:scale-[1.03]"
              />
              <span className="font-display text-lg font-semibold tracking-tight text-[var(--ink-primary)] leading-none">
                Rupiya
              </span>
            </Link>
          </div>

          {/* Center Floating Matte-Pine Pill Dock */}
          <nav
            aria-label="Primary"
            className="rounded-full bg-[var(--dock-bg)] border border-[var(--dock-border)] p-1 backdrop-blur-xl flex items-center gap-0.5 shadow-sm"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative px-3.5 py-1.5 rounded-full text-[13px] transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? "text-[var(--dock-ink)] font-medium"
                      : "text-[var(--dock-muted)] hover:text-[var(--dock-ink)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-[var(--dock-pill)]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span>{item.label}</span>
                    {item.hasDot && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[#E88270] shrink-0"
                        title={`${openLeaksCount} open`}
                        aria-label={`${openLeaksCount} open leaks`}
                      />
                    )}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Right Utilities: Rescued Pill + Language Select + ThemeToggle */}
          <div className="flex items-center justify-end gap-2">
            <div
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[var(--safe-bg)] border border-[var(--safe-border)] text-[var(--safe)] text-[12px] font-semibold tabular-nums whitespace-nowrap"
              title="Total money rescued"
            >
              <span className="hidden xl:inline font-medium opacity-85">
                {isEn ? "Rescued" : getUiText(language, "kpiMoneyRescued")}
              </span>
              <span>{formatINR(totalMoneyRescuedInr)}</span>
            </div>

            <div className="relative inline-flex items-center">
              <Languages
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--ink-secondary)]"
                strokeWidth={1.7}
              />
              <select
                aria-label="Select language"
                value={language}
                onChange={handleLanguageChange}
                className="h-9 pl-7 pr-6 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--ink-primary)] appearance-none cursor-pointer focus:outline-none focus:border-[var(--border-strong)] transition-colors max-w-[122px]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option
                    key={lang.code}
                    value={lang.code}
                    className="bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                  >
                    {lang.nativeName}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--ink-muted)]"
                strokeWidth={1.7}
              />
            </div>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Mobile Compact Frosted Top Header */}
      <header className="md:hidden sticky top-0 z-30 bg-[var(--bg-canvas)]/88 backdrop-blur-md border-b border-[var(--border-hairline)]">
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 shrink-0"
            aria-label="Rupiya"
          >
            <RupiyaLogo
              variant="crest"
              size={26}
              className="shrink-0 rounded-[7px] ring-1 ring-[var(--border-strong)]/60"
            />
            <span className="font-display text-[17px] font-semibold tracking-tight text-[var(--ink-primary)] leading-none">
              Rupiya
            </span>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative inline-flex items-center">
              <Languages
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--ink-secondary)]"
                strokeWidth={1.7}
              />
              <select
                aria-label="Select language"
                value={language}
                onChange={handleLanguageChange}
                className="h-9 pl-7 pr-6 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--ink-primary)] appearance-none cursor-pointer focus:outline-none focus:border-[var(--border-strong)] max-w-[110px]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option
                    key={lang.code}
                    value={lang.code}
                    className="bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                  >
                    {lang.nativeName}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 h-3 w-3 text-[var(--ink-muted)]"
                strokeWidth={1.7}
              />
            </div>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Centered Content Area */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--ink-primary)] leading-tight truncate">
              {title}
            </h1>
            {rightAction !== undefined && (
              <div className="shrink-0">{rightAction}</div>
            )}
          </div>

          {children}
        </motion.div>
      </main>

      {/* Mobile Quick-Action Backdrop & Popover */}
      <AnimatePresence>
        {quickMenuOpen && (
          <>
            <motion.div
              key="quick-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setQuickMenuOpen(false)}
              aria-hidden="true"
              className="md:hidden fixed inset-0 z-[35] bg-black/20 backdrop-blur-[1px]"
            />

            <motion.div
              key="quick-menu"
              role="menu"
              aria-label="Quick actions"
              initial={{ opacity: 0, y: 14, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              transition={{ type: "spring", stiffness: 460, damping: 30 }}
              className="md:hidden fixed bottom-[76px] left-1/2 -translate-x-1/2 z-40 rounded-2xl bg-[var(--dock-bg)] border border-[var(--dock-border)] backdrop-blur-xl shadow-[0_14px_36px_rgba(17,26,21,0.38)] p-1.5 flex items-center gap-1"
            >
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <motion.div key={action.href} whileTap={{ scale: 0.94 }}>
                    <Link
                      href={action.href}
                      role="menuitem"
                      onClick={() => setQuickMenuOpen(false)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12.5px] font-medium text-[var(--dock-ink)] hover:bg-[var(--dock-pill)]/75 transition-colors whitespace-nowrap"
                    >
                      <Icon
                        className="h-3.5 w-3.5 text-[#A3B18A] shrink-0"
                        strokeWidth={1.8}
                      />
                      <span>{action.label}</span>
                    </Link>
                  </motion.div>
                );
              })}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Mobile Floating Morphing Pill Bottom Dock */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40"
      >
        <div className="rounded-full bg-[var(--dock-bg)] border border-[var(--dock-border)] backdrop-blur-xl shadow-[0_12px_32px_rgba(17,26,21,0.34)] p-1.5 flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <motion.div
                key={item.href}
                layout
                whileTap={{ scale: 0.92 }}
                transition={SPRING_PILL}
                className="relative"
              >
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={item.mobileLabel}
                  onClick={() => setQuickMenuOpen(false)}
                  className={`relative flex items-center justify-center rounded-full transition-colors ${
                    active
                      ? "h-10 px-3.5 gap-1.5 text-[var(--dock-ink)]"
                      : "h-10 w-10 text-[var(--dock-muted)] hover:text-[var(--dock-ink)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-[var(--dock-pill)]"
                    />
                  )}

                  <span className="relative z-10 flex items-center gap-1.5">
                    <span className="relative inline-flex">
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                      {item.hasDot && (
                        <span
                          className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#E88270] ring-1 ring-[#16221B]"
                          aria-label={`${openLeaksCount} open leaks`}
                        />
                      )}
                    </span>
                    <AnimatePresence initial={false} mode="popLayout">
                      {active && (
                        <motion.span
                          key={item.href}
                          initial={{ opacity: 0, width: 0 }}
                          animate={{ opacity: 1, width: "auto" }}
                          exit={{ opacity: 0, width: 0 }}
                          transition={{ duration: 0.16 }}
                          className="text-[12.5px] font-semibold leading-none whitespace-nowrap overflow-hidden"
                        >
                          {item.mobileLabel}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </span>
                </Link>
              </motion.div>
            );
          })}

          <span
            aria-hidden="true"
            className="h-5 w-px bg-[var(--dock-border)] mx-0.5 shrink-0"
          />

          {/* Quick-Action + Spring Button */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={() => setQuickMenuOpen((prev) => !prev)}
            aria-expanded={quickMenuOpen}
            aria-label={quickMenuOpen ? "Close quick actions" : "Quick actions"}
            className="h-10 w-10 rounded-full bg-[#A3B18A] text-[#16221B] inline-flex items-center justify-center shrink-0 shadow-xs cursor-pointer"
          >
            <motion.span
              animate={{ rotate: quickMenuOpen ? 45 : 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 24 }}
              className="inline-flex items-center justify-center"
            >
              <Plus className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </motion.span>
          </motion.button>
        </div>
      </nav>

      {/* Global Recovery Drawer */}
      <RecoveryDrawer />
    </div>
  );
}
