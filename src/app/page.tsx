"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Languages,
  Loader2,
  ScanLine,
  ShieldAlert,
} from "lucide-react";
import { motion } from "motion/react";
import { AppShell } from "@/components/AppShell";
import { useChupkeSe } from "@/lib/store";
import { getUiText } from "@/lib/i18n";
import {
  formatINR,
  formatINRCompact,
  LEAK_CATEGORY_META,
} from "@/lib/finance";
import {
  SUPPORTED_LANGUAGES,
  type ActivityTransaction,
  type IndianLanguageCode,
  type MoneyLeak,
} from "@/types/chupkese";

type QueueFilter = "open" | "disputed" | "recovered";
type MainTab = "leaks" | "activity";

const INCOME_CHIPS = [
  { label: "₹40k", value: 40000 },
  { label: "₹75k", value: 75000 },
  { label: "₹1.2L", value: 120000 },
  { label: "₹2L", value: 200000 },
] as const;

const GOAL_CHIPS = ["Emergency Fund", "Travel", "Home", "Invest"] as const;

function getCategoryBadgeClasses(tone: "danger" | "warn" | "prism"): string {
  switch (tone) {
    case "danger":
      return "bg-[var(--danger-bg)] text-[var(--danger)] border-[var(--danger-border)]";
    case "warn":
      return "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn-border)]";
    case "prism":
      return "bg-[var(--prism-bg)] text-[var(--prism)] border-[var(--prism-border)]";
  }
}

function getPaymentRailBadgeClasses(
  rail: ActivityTransaction["paymentRail"]
): string {
  switch (rail) {
    case "UPI AutoPay":
      return "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn-border)]";
    case "Card":
      return "bg-[var(--prism-bg)] text-[var(--prism)] border-[var(--prism-border)]";
    default:
      return "bg-[var(--bg-well)] text-[var(--ink-secondary)] border-[var(--border-hairline)]";
  }
}

function resolveLeakForTransaction(
  txn: ActivityTransaction,
  leaks: MoneyLeak[]
): MoneyLeak {
  if (txn.leakId) {
    const exact = leaks.find((l) => l.id === txn.leakId);
    if (exact) return exact;
  }

  const firstWord = txn.merchant.trim().toLowerCase().split(/\s+/)[0];
  if (firstWord) {
    const byMerchant = leaks.find((l) =>
      l.merchant.toLowerCase().includes(firstWord)
    );
    if (byMerchant) return byMerchant;
  }

  const byAmount = leaks.find((l) => l.amountInr === txn.amountInr);
  if (byAmount) return byAmount;

  return {
    id: txn.leakId || `leak_${txn.id}`,
    title: txn.note || `${txn.merchant} flagged charge`,
    merchant: txn.merchant,
    category:
      txn.paymentRail === "UPI AutoPay"
        ? "upi_autopay_trap"
        : txn.paymentRail === "Card"
          ? "credit_card_fee"
          : "dark_pattern_fee",
    amountInr: txn.amountInr,
    isRecurringMonthly: txn.paymentRail === "UPI AutoPay",
    annualizedDrainInr:
      txn.paymentRail === "UPI AutoPay" ? txn.amountInr * 12 : txn.amountInr,
    detectedDate: txn.date,
    sourceDoc: txn.source,
    summary: txn.note || `Flagged ${txn.paymentRail} charge at ${txn.merchant}.`,
    evidenceSnippet: `${txn.date} · ${txn.paymentRail} · ${formatINR(txn.amountInr)}`,
    indianRuleHint:
      "RBI Consumer Protection & NPCI UPI dispute guidelines apply.",
    prism: {
      isLeakProb: 0.88,
      overchargeOrTrapProb: 0.84,
      recoverabilityProb: 0.8,
      severityLabel: "high",
      severityScore: 3,
    },
    status: "open",
  };
}

export default function OverviewPage() {
  const {
    language,
    leaks,
    transactions,
    onboardingDismissed,
    completeOnboarding,
    warranties,
    cooldowns,
    resolveCooldown,
    openRecoveryDrawer,
    totalMonthlyLeaksInr,
    tenYearSipLostInr,
    totalMoneyRescuedInr,
  } = useChupkeSe();

  const isEn = language === "en-IN";
  const [mainTab, setMainTab] = useState<MainTab>("leaks");
  const [filter, setFilter] = useState<QueueFilter>("open");
  const [selectedIncome, setSelectedIncome] = useState<number>(75000);
  const [selectedGoal, setSelectedGoal] = useState<string>("Emergency Fund");
  const [translatedByLang, setTranslatedByLang] = useState<
    Partial<Record<IndianLanguageCode, Record<string, string>>>
  >({});
  const [showTranslated, setShowTranslated] = useState(true);
  const [isTranslating, setIsTranslating] = useState(false);

  const showOnboarding =
    leaks.length === 0 && transactions.length === 0 && !onboardingDismissed;

  const activeLang =
    SUPPORTED_LANGUAGES.find((item) => item.code === language) ??
    SUPPORTED_LANGUAGES[0];

  const currentLangTranslations = translatedByLang[language];
  const hasTranslationForCurrentLang =
    !isEn &&
    Boolean(currentLangTranslations) &&
    Object.keys(currentLangTranslations ?? {}).length > 0;

  const counts = useMemo(() => {
    let open = 0;
    let disputed = 0;
    let recovered = 0;
    for (const leak of leaks) {
      if (leak.status === "open") open += 1;
      else if (leak.status === "disputed") disputed += 1;
      else if (leak.status === "recovered") recovered += 1;
    }
    return { open, disputed, recovered };
  }, [leaks]);

  const filteredLeaks = useMemo(
    () => leaks.filter((leak) => leak.status === filter),
    [leaks, filter]
  );

  const coolingItems = useMemo(
    () => cooldowns.filter((item) => item.status === "cooling"),
    [cooldowns]
  );

  const leakBreakdown = useMemo(() => {
    const activeLeaks = leaks.filter(
      (l) => l.status === "open" || l.status === "disputed"
    );
    let autopay = 0;
    let overcharges = 0;
    let cardFees = 0;

    for (const leak of activeLeaks) {
      const annual = leak.isRecurringMonthly
        ? leak.annualizedDrainInr
        : leak.amountInr;
      if (
        leak.category === "upi_autopay_trap" ||
        leak.category === "zombie_subscription"
      ) {
        autopay += annual;
      } else if (
        leak.category === "dark_pattern_fee" ||
        leak.category === "bill_overcharge" ||
        leak.category === "illegal_service_charge"
      ) {
        overcharges += annual;
      } else {
        cardFees += annual;
      }
    }

    const total = Math.max(1, autopay + overcharges + cardFees);

    return [
      {
        id: "autopay",
        label: "AutoPay",
        pct: Math.round((autopay / total) * 100),
        color: "var(--danger)",
      },
      {
        id: "overcharges",
        label: "Overcharges",
        pct: Math.round((overcharges / total) * 100),
        color: "var(--warn)",
      },
      {
        id: "cards",
        label: "Card Fees",
        pct: Math.round((cardFees / total) * 100),
        color: "var(--safe)",
      },
    ];
  }, [leaks]);

  const handleTranslateLeaks = async () => {
    if (isEn || isTranslating || leaks.length === 0) return;
    if (hasTranslationForCurrentLang) {
      setShowTranslated((prev) => !prev);
      return;
    }

    setIsTranslating(true);
    try {
      const targetLeaks = leaks.slice(0, 12);
      const texts = targetLeaks.map((leak) => leak.title);

      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          texts,
          targetLanguage: language,
          sourceLanguage: "en-IN",
        }),
      });
      if (!res.ok) return;

      const data = (await res.json()) as { translations?: string[] };
      const translations = Array.isArray(data.translations)
        ? data.translations
        : [];

      const entries = targetLeaks.map(
        (leak, idx) => [leak.id, (translations[idx] || leak.title).trim()] as const
      );

      setTranslatedByLang((prev) => ({
        ...prev,
        [language]: Object.fromEntries(entries),
      }));
      setShowTranslated(true);
    } finally {
      setIsTranslating(false);
    }
  };

  const getDisplayTitle = (leak: MoneyLeak): string => {
    if (!isEn && showTranslated && currentLangTranslations?.[leak.id]) {
      return currentLangTranslations[leak.id];
    }
    return leak.title;
  };

  const filterTabs: { id: QueueFilter; label: string; count: number }[] = [
    { id: "open", label: "Open", count: counts.open },
    { id: "disputed", label: "Disputed", count: counts.disputed },
    { id: "recovered", label: "Recovered", count: counts.recovered },
  ];

  const mainTabs: { id: MainTab; label: string; count: number }[] = [
    {
      id: "leaks",
      label: isEn ? "Leaks" : getUiText(language, "leakQueueTitle"),
      count: leaks.length,
    },
    { id: "activity", label: "Activity", count: transactions.length },
  ];

  return (
    <AppShell title={isEn ? "Overview" : getUiText(language, "navOverview")}>
      {/* Primary Dark Forest Hero Card */}
      <section aria-label="Monthly Leaks">
        <div className="forest-dark-card p-5 sm:p-6">
          <div className="text-[12px] font-medium text-[var(--hero-muted)]">
            {isEn ? "Monthly Leaks" : getUiText(language, "kpiMonthlyLeaks")}
          </div>

          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-display tabular-nums text-[38px] sm:text-[46px] font-semibold tracking-[-0.03em] text-[var(--hero-ink)] leading-none">
              {formatINR(totalMonthlyLeaksInr)}
            </span>
            <span className="text-[15px] font-medium text-[var(--hero-muted)]">
              /mo
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-black/20 border border-[var(--hero-border)] px-3 py-1 text-[12px] text-[var(--hero-ink)] tabular-nums">
              10-yr SIP:
              <span className="ml-1 font-semibold text-[#E88270]">
                {formatINRCompact(tenYearSipLostInr)}
              </span>
            </span>
            <span className="inline-flex items-center rounded-full bg-white/10 border border-[var(--hero-border)] px-3 py-1 text-[12px] text-[var(--hero-ink)] tabular-nums">
              Rescued:
              <span className="ml-1 font-semibold text-[var(--hero-muted)]">
                {formatINR(totalMoneyRescuedInr)}
              </span>
            </span>
          </div>

          <div className="mt-5 flex items-center gap-2.5">
            <motion.div whileTap={{ scale: 0.98 }}>
              <Link
                href="/xray"
                className="h-9.5 px-4 rounded-[10px] bg-[var(--forest-parchment)] hover:bg-[var(--hero-ink)] text-[var(--forest-obsidian)] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <ScanLine className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span>
                  {isEn ? "Scan Bill" : getUiText(language, "ctaScanShort")}
                </span>
              </Link>
            </motion.div>

            <motion.div whileTap={{ scale: 0.98 }}>
              <Link
                href="/firewall"
                className="h-9.5 px-4 rounded-[10px] bg-white/10 hover:bg-white/15 border border-[var(--hero-border)] text-[var(--hero-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <ShieldAlert
                  className="h-3.5 w-3.5 text-[var(--hero-muted)]"
                  strokeWidth={1.7}
                />
                <span>
                  {isEn ? "Check Spend" : getUiText(language, "navFirewall")}
                </span>
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Clean 2-Step First-Time Onboarding */}
      {showOnboarding && (
        <section aria-label="Quick setup" className="mt-5">
          <div className="editorial-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
                Quick Setup
              </h2>
              <button
                type="button"
                onClick={() => completeOnboarding()}
                className="text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
              >
                Skip
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Step 1: Monthly Income */}
              <div className="space-y-2">
                <div className="text-[12px] font-medium text-[var(--ink-secondary)]">
                  1. Monthly Income
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {INCOME_CHIPS.map((chip) => {
                    const active = selectedIncome === chip.value;
                    return (
                      <motion.button
                        key={chip.value}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setSelectedIncome(chip.value)}
                        className={`h-8.5 px-3 rounded-full text-[12.5px] font-medium tabular-nums border transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                            : "bg-[var(--bg-surface-elevated)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        {chip.label}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Savings Goal */}
              <div className="space-y-2">
                <div className="text-[12px] font-medium text-[var(--ink-secondary)]">
                  2. Savings Goal
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {GOAL_CHIPS.map((goal) => {
                    const active = selectedGoal === goal;
                    return (
                      <motion.button
                        key={goal}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setSelectedGoal(goal)}
                        className={`h-8.5 px-3 rounded-full text-[12.5px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                            : "bg-[var(--bg-surface-elevated)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        {goal}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() =>
                  completeOnboarding({
                    monthlyIncomeInr: selectedIncome,
                    savingsGoalName: selectedGoal,
                  })
                }
                className="h-9 px-4 rounded-[10px] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Save & Continue</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} />
              </motion.button>
            </div>
          </div>
        </section>
      )}

      {/* Main Content Grid */}
      <section className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Active Leaks & Activity Card */}
        <div className="lg:col-span-8 editorial-card overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2.5">
            {/* Leaks | Activity Segmented Toggle */}
            <div
              role="tablist"
              aria-label="Primary queue view"
              className="inline-flex items-center rounded-full bg-[var(--bg-well)] p-0.5 border border-[var(--border-hairline)]"
            >
              {mainTabs.map((tab) => {
                const active = mainTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMainTab(tab.id)}
                    className={`relative px-3 py-1 rounded-full text-[12.5px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "text-[var(--ink-primary)] font-semibold"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="overview-main-tab-pill"
                        transition={{
                          type: "spring",
                          stiffness: 440,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] shadow-xs"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <span>{tab.label}</span>
                      <span className="tabular-nums text-[11px] text-[var(--ink-muted)]">
                        {tab.count}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {mainTab === "leaks" ? (
              <div className="flex items-center gap-2 flex-wrap">
                {!isEn && leaks.length > 0 && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={handleTranslateLeaks}
                    disabled={isTranslating}
                    className="h-8 px-2.5 rounded-full bg-[var(--prism-bg)] hover:opacity-90 border border-[var(--prism-border)] disabled:opacity-60 text-[var(--prism)] text-[12px] font-medium inline-flex items-center gap-1.5 transition-opacity cursor-pointer"
                  >
                    {isTranslating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : hasTranslationForCurrentLang ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    ) : (
                      <Languages className="h-3.5 w-3.5" strokeWidth={1.6} />
                    )}
                    <span>
                      {isTranslating
                        ? "Translating…"
                        : hasTranslationForCurrentLang
                          ? showTranslated
                            ? "English"
                            : activeLang.nativeName
                          : "Translate"}
                    </span>
                  </motion.button>
                )}

                <div
                  role="tablist"
                  aria-label="Filter leaks"
                  className="inline-flex items-center rounded-full bg-[var(--bg-well)] p-0.5 border border-[var(--border-hairline)]"
                >
                  {filterTabs.map((tab) => {
                    const active = filter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilter(tab.id)}
                        className={`relative px-2.5 py-1 rounded-full text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? "text-[var(--ink-primary)] font-semibold"
                            : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="overview-filter-pill"
                            transition={{
                              type: "spring",
                              stiffness: 440,
                              damping: 32,
                            }}
                            className="absolute inset-0 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] shadow-xs"
                          />
                        )}
                        <span className="relative z-10 inline-flex items-center gap-1.5">
                          <span>{tab.label}</span>
                          <span className="tabular-nums text-[11px] text-[var(--ink-muted)]">
                            {tab.count}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <span className="text-[12px] text-[var(--ink-muted)] tabular-nums">
                UPI · Card · AutoPay · Cash
              </span>
            )}
          </div>

          {mainTab === "leaks" ? (
            filteredLeaks.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-3">
                <p className="text-[13.5px] font-medium text-[var(--ink-secondary)]">
                  {leaks.length === 0
                    ? "No leaks detected yet"
                    : "No leaks in this view"}
                </p>
                {leaks.length === 0 && (
                  <Link
                    href="/xray"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)] px-4 text-[12.5px] font-semibold transition-colors"
                  >
                    <ScanLine className="h-3.5 w-3.5" strokeWidth={1.7} />
                    <span>Scan your first bill</span>
                  </Link>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {filteredLeaks.map((leak) => {
                  const meta = LEAK_CATEGORY_META[leak.category];
                  const trapPct = Math.round(
                    (leak.prism?.overchargeOrTrapProb ?? 0.85) * 100
                  );
                  const isRecovered = leak.status === "recovered";

                  return (
                    <li
                      key={leak.id}
                      className="px-4 sm:px-5 py-3.5 hover:bg-[var(--bg-surface-elevated)]/65 transition-colors"
                    >
                      {/* Top Line: Merchant + Category Pill + Amount */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                            {leak.merchant}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-[6px] border px-1.5 py-0.5 text-[11px] font-medium shrink-0 ${getCategoryBadgeClasses(
                              meta.tone
                            )}`}
                          >
                            {meta.shortLabel}
                          </span>
                        </div>

                        <span
                          className={`tabular-nums text-[14px] font-semibold shrink-0 ${
                            isRecovered
                              ? "text-[var(--safe)]"
                              : "text-[var(--danger)]"
                          }`}
                        >
                          {formatINR(leak.amountInr)}
                          {leak.isRecurringMonthly ? "/mo" : ""}
                        </span>
                      </div>

                      {/* Bottom Line: Single-line title + Confidence pill + Recover CTA */}
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <p className="text-[13px] text-[var(--ink-secondary)] line-clamp-1 min-w-0">
                          {getDisplayTitle(leak)}
                        </p>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="tabular-nums rounded-[6px] bg-[var(--prism-bg)] border border-[var(--prism-border)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--prism)]">
                            {trapPct}%
                          </span>

                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.98 }}
                            onClick={() => openRecoveryDrawer(leak)}
                            className={`h-8 px-3 rounded-[8px] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                              isRecovered
                                ? "bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                                : "bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)]"
                            }`}
                          >
                            <span>
                              {isEn
                                ? "Recover"
                                : getUiText(language, "ctaRecover")}
                            </span>
                            <ArrowRight className="h-3 w-3" strokeWidth={1.8} />
                          </motion.button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : transactions.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-3">
              <p className="text-[13.5px] font-medium text-[var(--ink-secondary)]">
                No activity logged yet
              </p>
              <Link
                href="/xray"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)] px-4 text-[12.5px] font-semibold transition-colors"
              >
                <ScanLine className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Scan statement or SMS</span>
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {transactions.map((txn) => (
                <li
                  key={txn.id}
                  className="px-4 sm:px-5 py-3 hover:bg-[var(--bg-surface-elevated)]/65 transition-colors"
                >
                  {/* Top Line: Merchant + Payment Rail Pill + Amount */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                        {txn.merchant}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-[6px] border px-1.5 py-0.5 text-[11px] font-medium shrink-0 ${getPaymentRailBadgeClasses(
                          txn.paymentRail
                        )}`}
                      >
                        {txn.paymentRail}
                      </span>
                    </div>

                    <span
                      className={`tabular-nums text-[14px] font-semibold shrink-0 ${
                        txn.isLeak
                          ? "text-[var(--danger)]"
                          : "text-[var(--ink-primary)]"
                      }`}
                    >
                      {formatINR(txn.amountInr)}
                    </span>
                  </div>

                  {/* Bottom Line: Date + Category + Leak badge linking to RecoveryDrawer */}
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[12px] text-[var(--ink-muted)] min-w-0 truncate">
                      <span className="tabular-nums shrink-0">{txn.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{txn.category}</span>
                    </div>

                    {txn.isLeak && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() =>
                          openRecoveryDrawer(
                            resolveLeakForTransaction(txn, leaks)
                          )
                        }
                        className="shrink-0 inline-flex items-center gap-1 rounded-[6px] bg-[var(--danger-bg)] hover:opacity-90 border border-[var(--danger-border)] px-2 py-0.5 text-[11px] font-semibold text-[var(--danger)] transition-opacity cursor-pointer"
                      >
                        <span>Leak</span>
                        <ArrowRight className="h-2.5 w-2.5" strokeWidth={2} />
                      </motion.button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Compact Side Rail */}
        <div className="lg:col-span-4 space-y-4">
          {/* Mini Leak Mix Bar */}
          <div className="editorial-card p-4">
            <div
              className="h-1.5 w-full rounded-full overflow-hidden flex bg-[var(--bg-well)] gap-[2px]"
              role="img"
              aria-label="Leak category mix"
            >
              {leakBreakdown.map((bucket) =>
                bucket.pct > 0 ? (
                  <div
                    key={bucket.id}
                    style={{
                      width: `${bucket.pct}%`,
                      backgroundColor: bucket.color,
                    }}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                  />
                ) : null
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)]">
              {leakBreakdown.map((bucket) => (
                <span
                  key={bucket.id}
                  className="inline-flex items-center gap-1.5 tabular-nums min-w-0"
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: bucket.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{bucket.label}</span>
                  <span className="text-[var(--ink-muted)]">{bucket.pct}%</span>
                </span>
              ))}
            </div>
          </div>

          {/* Cooldowns */}
          <div className="editorial-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                {isEn ? "Cooldowns" : getUiText(language, "cooldownVaultTitle")}
              </h2>
              <Link
                href="/firewall"
                className="text-[12px] font-medium text-[var(--safe)] hover:text-[var(--ink-primary)] inline-flex items-center gap-0.5 transition-colors"
              >
                <span>Firewall</span>
                <ArrowRight className="h-3 w-3" strokeWidth={1.6} />
              </Link>
            </div>

            {coolingItems.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-[var(--ink-muted)]">
                No items cooling.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                {coolingItems.map((item) => (
                  <li
                    key={item.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                        {item.itemName}
                      </div>
                      <div className="text-[12px] font-semibold tabular-nums text-[var(--ink-muted)]">
                        {formatINR(item.priceInr)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => resolveCooldown(item.id, "rescued")}
                        className="h-7 px-2.5 rounded-[7px] bg-[var(--safe-bg)] hover:opacity-90 border border-[var(--safe-border)] text-[var(--safe)] text-[11.5px] font-semibold transition-opacity cursor-pointer"
                      >
                        Saved
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => resolveCooldown(item.id, "bought")}
                        className="h-7 px-2.5 rounded-[7px] bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-well)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] text-[11.5px] font-medium transition-colors cursor-pointer"
                      >
                        Bought
                      </motion.button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Returns */}
          <div className="editorial-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                {isEn ? "Returns" : getUiText(language, "warrantyVaultTitle")}
              </h2>
              <span className="tabular-nums text-[12px] text-[var(--ink-muted)]">
                {warranties.length}
              </span>
            </div>

            {warranties.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-[var(--ink-muted)]">
                No returns tracked.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                {warranties.map((warranty) => {
                  const closed = warranty.daysLeftReturn <= 0;
                  const urgent = !closed && warranty.daysLeftReturn <= 3;
                  const soon = !closed && warranty.daysLeftReturn <= 7;
                  const badgeClasses = closed
                    ? "bg-[var(--bg-well)] text-[var(--ink-muted)] border-[var(--border-hairline)]"
                    : urgent
                      ? "bg-[var(--danger-bg)] text-[var(--danger)] border-[var(--danger-border)]"
                      : soon
                        ? "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn-border)]"
                        : "bg-[var(--safe-bg)] text-[var(--safe)] border-[var(--safe-border)]";

                  return (
                    <li
                      key={warranty.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                    >
                      <span className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                        {warranty.productName}
                      </span>
                      <span
                        className={`shrink-0 rounded-[6px] border px-2 py-0.5 tabular-nums text-[11px] font-medium ${badgeClasses}`}
                      >
                        {closed ? "Warranty" : `${warranty.daysLeftReturn}d left`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
