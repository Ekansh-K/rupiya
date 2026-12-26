"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Languages,
  LayoutGrid,
  Loader2,
  Plus,
  Radio,
  ScanLine,
  ShieldAlert,
  Users,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useChupkeSe } from "@/lib/store";
import { getUiText } from "@/lib/i18n";
import { calcWorkHours, formatINR } from "@/lib/finance";
import {
  SUPPORTED_LANGUAGES,
  type IndianLanguageCode,
  type IngestedSmsEvent,
} from "@/types/chupkese";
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

interface LiveDemoTrigger {
  id: string;
  label: string;
  tag: string;
  tone: "warn" | "danger" | "prism";
  sender: string;
  sms: string;
}

const LIVE_DEMO_TRIGGERS: LiveDemoTrigger[] = [
  {
    id: "otp-myntra",
    label: "Simulate ₹7,499 Myntra OTP",
    tag: "OTP Firewall",
    tone: "warn",
    sender: "VM-HDFCBK",
    sms: "OTP 482910 for Rs.7,499.00 at MYNTRA DESIGNS on HDFC Card XX4410. Valid for 5 mins. Do not share.",
  },
  {
    id: "autopay-fitpulse",
    label: "Simulate ₹499 AutoPay Debit",
    tag: "AutoPay Leak",
    tone: "danger",
    sender: "AX-HDFCBK",
    sms: "Rs.499.00 debited via UPI AutoPay mandate to FitPulse Pro on 26-Dec-26. Ref UPI636019482101.",
  },
  {
    id: "failed-upi",
    label: "Simulate ₹1,850 Failed UPI",
    tag: "RBI ₹100/day",
    tone: "prism",
    sender: "JD-SBIUPI",
    sms: "Rs.1,850.00 debited from A/c XX8821 for UPI txn to Zomato Pay (Ref 636019991204) failed. Auto-reversal pending beyond T+1 day.",
  },
];

function getTriggerTagClasses(tone: LiveDemoTrigger["tone"]): string {
  if (tone === "danger") {
    return "bg-[var(--danger-bg)] text-[var(--danger)] border-[var(--danger-border)]";
  }
  if (tone === "warn") {
    return "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn-border)]";
  }
  return "bg-[var(--prism-bg)] text-[var(--prism)] border-[var(--prism-border)]";
}

export function AppShell({ title, rightAction, children }: AppShellProps) {
  const pathname = usePathname() ?? "/";
  const {
    language,
    setLanguage,
    totalMoneyRescuedInr,
    openLeaksCount,
    liveSmsBanner,
    ingestLiveSmsEvent,
    dismissLiveSmsBanner,
    openRecoveryDrawer,
    profile,
  } = useChupkeSe();

  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [simulatingId, setSimulatingId] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const isEn = language === "en-IN";

  // Auto-dismiss routine debit pills after 4 seconds
  useEffect(() => {
    if (liveSmsBanner?.kind !== "routine_debit") return;
    const timer = window.setTimeout(() => {
      dismissLiveSmsBanner();
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [liveSmsBanner, dismissLiveSmsBanner]);

  useEffect(() => {
    if (!quickMenuOpen && !syncModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setQuickMenuOpen(false);
        setSyncModalOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [quickMenuOpen, syncModalOpen]);

  const webhookUrl =
    syncModalOpen && typeof window !== "undefined"
      ? `${window.location.origin}/api/ingest/sms`
      : "/api/ingest/sms";

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSimulateTrigger = async (trigger: LiveDemoTrigger) => {
    if (simulatingId) return;
    setSimulatingId(trigger.id);
    setSyncError(null);
    try {
      const res = await fetch("/api/ingest/sms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sms: trigger.sms,
          sender: trigger.sender,
          monthlyIncomeInr: profile.monthlyIncomeInr,
          monthlyWorkHours: profile.monthlyWorkHours,
          language,
        }),
      });
      if (!res.ok) {
        throw new Error(`Sync failed (${res.status})`);
      }
      const data = (await res.json()) as
        | IngestedSmsEvent
        | { event?: IngestedSmsEvent };
      const event =
        data && typeof data === "object" && "event" in data
          ? data.event
          : (data as IngestedSmsEvent);

      if (event?.id) {
        ingestLiveSmsEvent(event);
      }
      setSyncModalOpen(false);
    } catch {
      setSyncError("Could not reach live SMS webhook.");
    } finally {
      setSimulatingId(null);
    }
  };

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

  const bannerWorkHours = liveSmsBanner
    ? (liveSmsBanner.workHoursCost ??
      calcWorkHours(
        liveSmsBanner.amountInr,
        profile.monthlyIncomeInr,
        profile.monthlyWorkHours
      ))
    : 0;

  const otpPrefillHref = liveSmsBanner
    ? `/firewall?prefill=${encodeURIComponent(
        `About to pay ${formatINR(liveSmsBanner.amountInr)} at ${liveSmsBanner.merchant} via OTP`
      )}`
    : "/firewall";

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors">
      {/* Floating Live SMS / OTP Alert Banner */}
      <AnimatePresence>
        {liveSmsBanner && (
          <motion.div
            key={liveSmsBanner.id}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.96 }}
            transition={SPRING_PILL}
            className="fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md pointer-events-none flex justify-center"
          >
            {liveSmsBanner.kind === "otp_checkout" ? (
              <div className="pointer-events-auto w-full rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--warn-border)] shadow-[0_14px_34px_rgba(17,26,21,0.24)] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-8 w-8 rounded-full bg-[var(--warn-bg)] border border-[var(--warn-border)] text-[var(--warn)] inline-flex items-center justify-center shrink-0">
                    <ShieldAlert className="h-4 w-4" strokeWidth={1.8} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--warn)] leading-tight">
                      Pre-Payment OTP Alert
                    </div>
                    <div className="text-[12.5px] font-semibold text-[var(--ink-primary)] tabular-nums truncate">
                      {formatINR(liveSmsBanner.amountInr)} OTP at{" "}
                      {liveSmsBanner.merchant} · {bannerWorkHours}h work
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Link
                    href={otpPrefillHref}
                    onClick={dismissLiveSmsBanner}
                    className="h-8 px-2.5 rounded-[8px] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)] text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <span>Check Spend</span>
                    <ArrowRight className="h-3 w-3" strokeWidth={2} />
                  </Link>
                  <button
                    type="button"
                    onClick={dismissLiveSmsBanner}
                    aria-label="Dismiss alert"
                    className="h-7 w-7 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-well)] inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            ) : liveSmsBanner.leak ? (
              <div className="pointer-events-auto w-full rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--danger-border)] shadow-[0_14px_34px_rgba(17,26,21,0.24)] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-8 w-8 rounded-full bg-[var(--danger-bg)] border border-[var(--danger-border)] text-[var(--danger)] inline-flex items-center justify-center shrink-0">
                    <AlertTriangle className="h-4 w-4" strokeWidth={1.8} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--danger)] leading-tight">
                      Live Leak Caught
                    </div>
                    <div className="text-[12.5px] font-semibold text-[var(--ink-primary)] tabular-nums truncate">
                      Caught {formatINR(liveSmsBanner.amountInr)} at{" "}
                      {liveSmsBanner.merchant}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (liveSmsBanner.leak) {
                        openRecoveryDrawer(liveSmsBanner.leak);
                      }
                      dismissLiveSmsBanner();
                    }}
                    className="h-8 px-2.5 rounded-[8px] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)] text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <span>Recover</span>
                    <ArrowRight className="h-3 w-3" strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={dismissLiveSmsBanner}
                    aria-label="Dismiss alert"
                    className="h-7 w-7 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-well)] inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--safe-border)] shadow-[0_10px_24px_rgba(17,26,21,0.18)] pl-3 pr-2 py-1.5 max-w-full">
                <span className="h-2 w-2 rounded-full bg-[var(--safe)] shrink-0" />
                <span className="text-[12.5px] font-medium text-[var(--ink-primary)] tabular-nums truncate">
                  Logged {formatINR(liveSmsBanner.amountInr)} at{" "}
                  {liveSmsBanner.merchant}
                </span>
                <button
                  type="button"
                  onClick={dismissLiveSmsBanner}
                  aria-label="Dismiss notice"
                  className="h-5 w-5 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="h-3 w-3" strokeWidth={2} />
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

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
                size={34}
                className="transition-transform group-hover:scale-[1.05]"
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
                  className={`relative px-2.5 lg:px-3.5 py-1.5 rounded-full text-[13px] transition-colors flex items-center gap-1.5 whitespace-nowrap ${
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

          {/* Right Utilities: Rescued Pill + Language Select + Auto-Sync + ThemeToggle */}
          <div className="flex items-center justify-end gap-2">
            <div
              className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[var(--safe-bg)] border border-[var(--safe-border)] text-[var(--safe)] text-[12px] font-semibold tabular-nums whitespace-nowrap"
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

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                setSyncError(null);
                setSyncModalOpen(true);
              }}
              aria-label="Auto SMS & UPI Sync"
              title="Auto SMS & UPI Sync"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer shrink-0"
            >
              <Radio
                className="h-4 w-4 text-[var(--safe)]"
                strokeWidth={1.8}
              />
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--safe)]"
              />
            </motion.button>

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
            <RupiyaLogo size={30} />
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

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                setSyncError(null);
                setSyncModalOpen(true);
              }}
              aria-label="Auto SMS & UPI Sync"
              title="Auto SMS & UPI Sync"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer shrink-0"
            >
              <Radio
                className="h-4 w-4 text-[var(--safe)]"
                strokeWidth={1.8}
              />
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--safe)]"
              />
            </motion.button>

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

      {/* Auto-Capture SMS & UPI Sync Modal */}
      <AnimatePresence>
        {syncModalOpen && (
          <motion.div
            key="auto-sync-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auto-sync-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
              onClick={() => setSyncModalOpen(false)}
              aria-hidden="true"
            />

            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={SPRING_PILL}
              className="relative z-10 w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[0_20px_48px_rgba(17,26,21,0.32)] overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-7 w-7 rounded-full bg-[var(--safe-bg)] border border-[var(--safe-border)] text-[var(--safe)] inline-flex items-center justify-center shrink-0">
                    <Radio className="h-3.5 w-3.5" strokeWidth={2} />
                  </span>
                  <h2
                    id="auto-sync-modal-title"
                    className="text-[15px] font-semibold text-[var(--ink-primary)] truncate"
                  >
                    Auto SMS & UPI Sync
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setSyncModalOpen(false)}
                  aria-label="Close"
                  className="h-8 w-8 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" strokeWidth={1.7} />
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                {/* Webhook URL */}
                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-[var(--ink-secondary)]">
                    Live Webhook URL
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-hairline)] px-3 py-2 text-[12.5px] font-medium text-[var(--ink-primary)] truncate select-all">
                      {webhookUrl}
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={handleCopyWebhook}
                      className="h-9 px-3 rounded-[10px] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                    >
                      {copiedWebhook ? (
                        <>
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.7} />
                          <span>Copy</span>
                        </>
                      )}
                    </motion.button>
                  </div>
                  <p className="text-[11.5px] leading-snug text-[var(--ink-muted)]">
                    Android MacroDroid / SMS Forwarder: POST JSON{" "}
                    <span className="text-[var(--ink-secondary)] font-medium">
                      {`{ "sms": "[sms_body]", "sender": "[sms_number]" }`}
                    </span>
                  </p>
                </div>

                {/* 3 Instant Live Demo Triggers */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-secondary)]">
                    <Zap className="h-3.5 w-3.5 text-[var(--warn)]" strokeWidth={1.9} />
                    <span>Instant Live Triggers</span>
                  </div>

                  <div className="space-y-2">
                    {LIVE_DEMO_TRIGGERS.map((trigger) => {
                      const loading = simulatingId === trigger.id;
                      return (
                        <motion.button
                          key={trigger.id}
                          type="button"
                          whileTap={{ scale: 0.985 }}
                          disabled={simulatingId !== null}
                          onClick={() => void handleSimulateTrigger(trigger)}
                          className="w-full rounded-[12px] bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-well)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] disabled:opacity-60 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                        >
                          <span className="text-[13px] font-semibold text-[var(--ink-primary)] truncate">
                            {trigger.label}
                          </span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            {loading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ink-secondary)]" />
                            ) : (
                              <span
                                className={`rounded-[6px] border px-2 py-0.5 text-[11px] font-medium ${getTriggerTagClasses(
                                  trigger.tone
                                )}`}
                              >
                                {trigger.tag}
                              </span>
                            )}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>

                  {syncError && (
                    <div className="rounded-[9px] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3 py-2 text-[12px] text-[var(--danger)]">
                      {syncError}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
