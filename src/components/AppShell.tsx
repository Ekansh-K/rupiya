"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
  Radio,
  ScanLine,
  Settings,
  ShieldAlert,
  Users,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useChupkeSe } from "@/lib/store";
import { getUiText } from "@/lib/i18n";
import { calcWorkHours, formatINR } from "@/lib/finance";
import {
  SUPPORTED_LANGUAGES,
  type IndianLanguageCode,
  type IngestedSmsEvent,
} from "@/types/chupkese";
import { RecoveryDrawer } from "@/components/RecoveryDrawer";
import { LiftText } from "@/components/LiftText";
import { RupiyaLogo } from "@/components/RupiyaLogo";
import { SettingsModal } from "@/components/SettingsModal";
import { AppTour } from "./AppTour";
import { ThemeToggle } from "@/components/ThemeToggle";

export interface AppShellProps {
  title: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}

const SPRING_PILL = { type: "spring", stiffness: 440, damping: 32 } as const;

const MotionLink = motion.create(Link);
const ROW_STEP = 52;
const BUBBLE_SPRING = { type: "spring", stiffness: 380, damping: 30, mass: 0.8 } as const;
const ORB_SPRING = { type: "spring", stiffness: 380, damping: 28 } as const;

let persistedDockHover: { index: number; hovered: boolean } = {
  index: 0,
  hovered: false,
};
let persistedActiveIndex = 0;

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
    profile, updateProfile,
  } = useChupkeSe();

  const reduceMotion = useReducedMotion();
  const navRef = useRef<HTMLElement>(null);
  const [bubble, setBubble] = useState(persistedDockHover);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const expandedIndex = bubble.hovered ? bubble.index : focusedIndex;
  const bubbleTransition = reduceMotion ? { duration: 0 } : BUBBLE_SPRING;
  const orbTransition = reduceMotion ? { duration: 0 } : ORB_SPRING;
  const mobileTransition = reduceMotion ? { duration: 0 } : SPRING_PILL;

  const updateBubble = useCallback(
    (next: { index: number; hovered: boolean }) => {
      persistedDockHover = next;
      setBubble((prev) =>
        prev.index === next.index && prev.hovered === next.hovered ? prev : next
      );
    },
    []
  );

  // If AppShell remounts with hovered=true after a route click and the pointer
  // has already drifted outside the sidebar, collapse cleanly on next move.
  useEffect(() => {
    if (!bubble.hovered) return;
    const handlePointerMove = (event: PointerEvent) => {
      const nav = navRef.current;
      if (!nav) return;
      const target = event.target as Node | null;
      if (target && nav.contains(target)) return;
      const rect = nav.getBoundingClientRect();
      const insideRect =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!insideRect) {
        updateBubble({ index: persistedDockHover.index, hovered: false });
      }
    };
    window.addEventListener("pointermove", handlePointerMove, {
      passive: true,
    });
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, [bubble.hovered, updateBubble]);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [tour,setTour]=useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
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
    if (!syncModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSyncModalOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [syncModalOpen]);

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
      label: isEn ? "Dashboard" : getUiText(language, "navOverview"),
      mobileLabel: isEn ? "Home" : getUiText(language, "navOverview"),
      icon: LayoutGrid,
      hasDot: openLeaksCount > 0,
    },
    {
      href: "/xray",
      label: isEn ? "Expense Scanner" : getUiText(language, "navXray"),
      mobileLabel: isEn ? "Scanner" : getUiText(language, "navXray"),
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
      label: isEn ? "Expenses" : getUiText(language, "navFamily"),
      mobileLabel: isEn ? "Expenses" : getUiText(language, "navFamily"),
      icon: Users,
      hasDot: false,
    },
  ];

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/" || pathname === "/spending";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const activeIndex = Math.max(
    0,
    navItems.findIndex((item) => isRouteActive(item.href))
  );
  const [initialActiveIndex] = useState(() => persistedActiveIndex);

  useEffect(() => {
    persistedActiveIndex = activeIndex;
  }, [activeIndex]);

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
        {liveSmsBanner && !profile.hideAmounts && (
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
                    className="btn-lift btn-lift-primary h-8 px-2.5 rounded-[8px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[12px] font-semibold inline-flex items-center whitespace-nowrap"
                  >
                    <LiftText>
                      <span>Check Spend</span>
                      <ArrowRight className="h-3 w-3" strokeWidth={2} />
                    </LiftText>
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
                    className="btn-lift btn-lift-primary h-8 px-2.5 rounded-[8px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[12px] font-semibold inline-flex items-center whitespace-nowrap cursor-pointer"
                  >
                    <LiftText>
                      <span>Recover</span>
                      <ArrowRight className="h-3 w-3" strokeWidth={2} />
                    </LiftText>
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

      <nav
        ref={navRef}
        aria-label="Primary"
        onMouseLeave={() =>
          updateBubble({ index: focusedIndex ?? bubble.index, hovered: false })
        }
        className="fixed left-4 top-1/2 -translate-y-1/2 z-40 hidden w-[60px] md:block"
      >
        <svg aria-hidden="true" width="0" height="0" className="absolute">
          <defs>
            <filter
              id="rupiya-dock-goo"
              x="-20%"
              y="-20%"
              width="140%"
              height="140%"
              colorInterpolationFilters="sRGB"
            >
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feColorMatrix
                in="blur"
                type="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10"
                result="goo"
              />
              <feComposite in="SourceGraphic" in2="goo" operator="atop" />
            </filter>
          </defs>
        </svg>

        {/* Size the filter region for the full 60px-tall bubble without blocking the page. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-[196px] drop-shadow-[0_12px_28px_rgba(17,26,21,0.28)]"
        >
          <div className="h-full" style={{ filter: "url(#rupiya-dock-goo)" }}>
            <div className="h-full w-[60px] rounded-full bg-[var(--dock-solid)]" />
            <motion.div
              initial={false}
              animate={{
                width: expandedIndex === null ? 60 : 184,
                y: (expandedIndex ?? bubble.index) * ROW_STEP,
              }}
              transition={bubbleTransition}
              className="absolute left-0 top-0 h-[60px] rounded-full bg-[var(--dock-solid)]"
            />
          </div>
        </div>

        <div className="relative z-10 flex flex-col gap-2 p-2">
          {/* Geometric Active & Hover Pills (true width + y, exact 22px radius — zero oval distortion!) */}
          <motion.span
            aria-hidden="true"
            initial={false}
            animate={{
              y: (expandedIndex ?? bubble.index) * ROW_STEP,
              width:
                expandedIndex !== null && expandedIndex !== activeIndex
                  ? 168
                  : 44,
              opacity:
                expandedIndex !== null && expandedIndex !== activeIndex ? 1 : 0,
            }}
            transition={bubbleTransition}
            className="pointer-events-none absolute left-2 top-2 h-11 rounded-[22px] bg-[var(--dock-pill)]/40"
          />
          <motion.span
            aria-hidden="true"
            initial={{
              y: initialActiveIndex * ROW_STEP,
              width: expandedIndex === initialActiveIndex ? 168 : 44,
            }}
            animate={{
              y: activeIndex * ROW_STEP,
              width: expandedIndex === activeIndex ? 168 : 44,
            }}
            transition={orbTransition}
            className="pointer-events-none absolute left-2 top-2 h-11 rounded-[22px] bg-[var(--dock-pill)]"
          />

          {navItems.map((item, index) => {
            const Icon = item.icon;
            const active = index === activeIndex;
            const expanded = index === expandedIndex;
            return (
              <MotionLink
                key={item.href}
                href={item.href} data-tour={item.href}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                onMouseEnter={() => updateBubble({ index, hovered: true })}
                onMouseMove={() => updateBubble({ index, hovered: true })}
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible")) {
                    updateBubble({ index, hovered: false });
                    setFocusedIndex(index);
                  }
                }}
                onBlur={() => setFocusedIndex(null)}
                initial={false}
                animate={{ width: expanded ? 168 : 44 }}
                transition={bubbleTransition}
                className={`relative z-10 flex h-11 items-center rounded-[22px] motion-safe:transition-colors ${
                  active || expanded ? "text-[var(--dock-ink)]" : "text-[var(--dock-muted)]"
                }`}
              >
                <span className="relative z-10 mx-3 inline-flex h-5 w-5 items-center justify-center shrink-0">
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  {item.hasDot && (
                    <span
                      className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#E88270] ring-1 ring-[var(--dock-solid)]"
                      title={`${openLeaksCount} open`}
                      aria-label={`${openLeaksCount} open leaks`}
                    />
                  )}
                </span>
                <span className="relative z-10 pointer-events-none overflow-hidden">
                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.span
                        key={item.href}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -6 }}
                        transition={reduceMotion ? { duration: 0 } : { duration: 0.16, delay: 0.04 }}
                        className="block truncate pl-0.5 pr-4 text-[13.5px] font-medium"
                      >
                        {item.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
              </MotionLink>
            );
          })}
        </div>
      </nav>

      {/* Desktop Top Header — Clean 2-Side Bar */}
      <header className="hidden md:block sticky top-0 z-30 bg-[var(--bg-canvas)]/85 backdrop-blur-md border-b border-[var(--border-hairline)]">
        <div className="rupiya-shell-container px-4 sm:px-6 md:pl-24 md:pr-8 h-16 flex items-center justify-between gap-3">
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

          {/* Right Utilities: Rescued Pill + Language Select + Auto-Sync + Settings + ThemeToggle */}
          <div className="flex items-center justify-end gap-2">
            <div
              className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[var(--safe-bg)] border border-[var(--safe-border)] text-[var(--safe)] text-[12px] font-semibold tabular-nums whitespace-nowrap"
              title="Total money rescued"
            >
              <span className="hidden xl:inline font-medium opacity-85">
                {isEn ? "Rescued" : getUiText(language, "kpiMoneyRescued")}
              </span>
              <span>{profile.hideAmounts?"••••":formatINR(totalMoneyRescuedInr)}</span>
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

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Settings"
              title="Settings"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </motion.button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Mobile Compact Frosted Top Header */}
      <header className="md:hidden sticky top-0 z-30 bg-[var(--bg-canvas)]/88 backdrop-blur-md border-b border-[var(--border-hairline)]">
        <div className="px-3.5 sm:px-4 h-14 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 shrink-0"
            aria-label="Rupiya"
          >
            <RupiyaLogo size={30} />
            <span className="max-[350px]:hidden font-display text-[17px] font-semibold tracking-tight text-[var(--ink-primary)] leading-none">
              Rupiya
            </span>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative inline-flex items-center">
              <Languages
                className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[var(--ink-secondary)]"
                strokeWidth={1.7}
              />
              <select
                aria-label="Select language"
                value={language}
                onChange={handleLanguageChange}
                className="h-9 pl-6.5 pr-5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--ink-primary)] appearance-none cursor-pointer focus:outline-none focus:border-[var(--border-strong)] max-w-[92px]"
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
                className="pointer-events-none absolute right-1.5 h-3 w-3 text-[var(--ink-muted)]"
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

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Settings"
              title="Settings"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </motion.button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Centered Content Area */}
      <main data-page={pathname} className="rupiya-shell-container px-4 sm:px-6 md:pl-24 md:pr-8 pt-5 pb-28 md:pb-12">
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

          {profile.hideAmounts ? <button className="solid w-full" onClick={()=>updateProfile({hideAmounts:false})}>Show financial details</button> : children}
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
                    Demo webhook URL
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-hairline)] px-3 py-2 text-[12.5px] font-medium text-[var(--ink-primary)] truncate select-all">
                      {webhookUrl}
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={handleCopyWebhook}
                      className="btn-lift btn-lift-primary h-9 px-3 rounded-[10px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[12px] font-semibold inline-flex items-center shrink-0 cursor-pointer"
                    >
                      <LiftText>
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
                      </LiftText>
                    </motion.button>
                  </div>
                  <p className="text-[11.5px] leading-snug text-[var(--ink-muted)]">
                    Use sample messages only. This demo shares a server queue across users. Never forward bank messages or real OTPs. Simulations can add entries to Activity.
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
                          className="btn-lift btn-lift-surface w-full rounded-[12px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] disabled:opacity-60 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left text-[var(--ink-primary)] cursor-pointer"
                        >
                          <span className="text-[13px] font-semibold truncate">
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
                whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                transition={mobileTransition}
                className="relative"
              >
                <Link
                  href={item.href} data-tour={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={item.mobileLabel}
                  className={`relative flex items-center justify-center rounded-full transition-colors ${
                    active
                      ? "h-10 px-3.5 gap-1.5 text-[var(--dock-ink)]"
                      : "h-10 w-10 text-[var(--dock-muted)] hover:text-[var(--dock-ink)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      transition={mobileTransition}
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
                          transition={{ duration: reduceMotion ? 0 : 0.16 }}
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
        </div>
      </nav>

      {tour && <AppTour onClose={()=>setTour(false)} />}
      {/* Global Settings Modal (85% Viewport Blurred Overlay) */}
      <SettingsModal
        open={settingsOpen}
        onTour={()=>{setSettingsOpen(false);setTour(true)}}
        onSync={()=>{setSettingsOpen(false);setSyncModalOpen(true)}}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Global Recovery Drawer */}
      <RecoveryDrawer />
    </div>
  );
}
