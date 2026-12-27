"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Languages,
  Loader2,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { motion } from "motion/react";
import { AppShell } from "@/components/AppShell";
import { LiftText } from "@/components/LiftText";
import { OnboardingFlow } from "@/components/OnboardingFlow";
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
    onboardingForced,
    warranties,
    cooldowns,
    resolveCooldown,
    openRecoveryDrawer,
    totalMonthlyLeaksInr,
    tenYearSipLostInr,
    recoveredFromLeaksInr,
    rescuedFromCooldownsInr,
  } = useChupkeSe();

  const isEn = language === "en-IN";
  const [mainTab, setMainTab] = useState<MainTab>("leaks");
  const [filter, setFilter] = useState<QueueFilter>("open");
  const [translatedByLang, setTranslatedByLang] = useState<
    Partial<Record<IndianLanguageCode, Record<string, string>>>
  >({});
  const [showTranslated, setShowTranslated] = useState(true);
  const [isTranslating, setIsTranslating] = useState(false);

  const showOnboarding =
    onboardingForced ||
    (leaks.length === 0 && transactions.length === 0 && !onboardingDismissed);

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

  const topOpenLeak = useMemo(
    () => leaks.find((leak) => leak.status === "open") ?? null,
    [leaks]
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

  if (showOnboarding) {
    return <OnboardingFlow />;
  }

  return (
    <AppShell title={isEn ? "Overview" : getUiText(language, "navOverview")}>
      {/* Top Row: Dark Forest Hero Card + Split Recoveries/Skipped Card */}
      <section
        aria-label="Summary"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
      >
        {/* Left: Dark Forest Hero Card with Engraved ₹ Watermark */}
        <div className="lg:col-span-8 forest-dark-card p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="text-[12px] font-medium text-[var(--hero-muted)]">
              {isEn
                ? "Monthly charges to review"
                : getUiText(language, "kpiMonthlyLeaks")}
            </div>

            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-display tabular-nums text-[38px] sm:text-[46px] font-semibold tracking-[-0.03em] text-[var(--hero-ink)] leading-none">
                {formatINR(totalMonthlyLeaksInr)}
              </span>
              <span className="text-[15px] font-medium text-[var(--hero-muted)]">
                /mo
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            {topOpenLeak ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => openRecoveryDrawer(topOpenLeak)}
                className="btn-lift btn-lift-hero-solid h-9.5 px-4 rounded-[10px] bg-[var(--hero-ink)] text-[var(--hero-to)] text-[13px] font-semibold inline-flex items-center cursor-pointer max-w-full"
              >
                <LiftText>
                  <span className="truncate">
                    Review {topOpenLeak.merchant}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                </LiftText>
              </motion.button>
            ) : (
              <motion.div whileTap={{ scale: 0.98 }}>
                <Link
                  href="/xray"
                  className="btn-lift btn-lift-hero-solid h-9.5 px-4 rounded-[10px] bg-[var(--hero-ink)] text-[var(--hero-to)] text-[13px] font-semibold inline-flex items-center"
                >
                  <LiftText>
                    <ScanLine className="h-3.5 w-3.5" strokeWidth={1.8} />
                    <span>
                      {isEn ? "Scan bill" : getUiText(language, "ctaScanShort")}
                    </span>
                  </LiftText>
                </Link>
              </motion.div>
            )}

            <motion.div whileTap={{ scale: 0.98 }}>
              <Link
                href="/firewall"
                className="btn-lift btn-lift-hero-ghost h-9.5 px-4 rounded-[10px] bg-white/10 border border-[var(--hero-border)] text-[var(--hero-ink)] text-[13px] font-medium inline-flex items-center"
              >
                <LiftText>
                  <ShieldAlert
                    className="btn-lift-sub h-3.5 w-3.5 text-[var(--hero-muted)]"
                    strokeWidth={1.7}
                  />
                  <span>
                    {isEn ? "Check spend" : getUiText(language, "navFirewall")}
                  </span>
                </LiftText>
              </Link>
            </motion.div>
          </div>
        </div>

        {/* Right: Split Outcomes Card (Recorded Recoveries + Purchases Skipped) */}
        <div className="lg:col-span-4 editorial-card p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-[var(--ink-muted)]">
                Recorded recoveries
              </div>
              <div className="mt-1 text-[24px] sm:text-[26px] font-semibold tracking-tight tabular-nums text-[var(--ink-primary)] leading-tight">
                {formatINR(recoveredFromLeaksInr)}
              </div>
            </div>
            <span className="h-8 w-8 rounded-full bg-[var(--safe-bg)] border border-[var(--safe-border)] text-[var(--safe)] inline-flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.8} />
            </span>
          </div>

          <div
            aria-hidden="true"
            className="my-3.5 border-t border-[var(--border-hairline)]"
          />

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-[var(--ink-muted)]">
                Purchases skipped
              </div>
              <div className="mt-1 text-[24px] sm:text-[26px] font-semibold tracking-tight tabular-nums text-[var(--ink-primary)] leading-tight">
                {formatINR(rescuedFromCooldownsInr)}
              </div>
            </div>
            <span className="h-8 w-8 rounded-full bg-[var(--prism-bg)] border border-[var(--prism-border)] text-[var(--prism)] inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.8} />
            </span>
          </div>
        </div>
      </section>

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
                    className="btn-lift btn-lift-prism h-8 px-2.5 rounded-full bg-[var(--prism-bg)] border border-[var(--prism-border)] disabled:opacity-60 text-[var(--prism)] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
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
                    className="btn-lift btn-lift-primary inline-flex h-9 items-center rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] px-4 text-[12.5px] font-semibold"
                  >
                    <LiftText>
                      <ScanLine className="h-3.5 w-3.5" strokeWidth={1.7} />
                      <span>Scan your first bill</span>
                    </LiftText>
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
                            className={`btn-lift h-8 px-3 rounded-[8px] text-[12px] font-medium inline-flex items-center cursor-pointer ${
                              isRecovered
                                ? "btn-lift-surface bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]"
                                : "btn-lift-primary bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                            }`}
                          >
                            <LiftText>
                              <span>
                                {isEn
                                  ? "Recover"
                                  : getUiText(language, "ctaRecover")}
                              </span>
                              <ArrowRight className="h-3 w-3" strokeWidth={1.8} />
                            </LiftText>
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
                className="btn-lift btn-lift-primary inline-flex h-9 items-center rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] px-4 text-[12.5px] font-semibold"
              >
                <LiftText>
                  <ScanLine className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>Scan statement or SMS</span>
                </LiftText>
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
                        className="btn-lift btn-lift-danger shrink-0 inline-flex items-center gap-1 rounded-[6px] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-2 py-0.5 text-[11px] font-semibold text-[var(--danger)] cursor-pointer"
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
          {/* On hold (Cooldowns) */}
          <div className="editorial-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                {isEn ? "On hold" : getUiText(language, "cooldownVaultTitle")}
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
                        className="btn-lift btn-lift-safe h-7 px-2.5 rounded-[7px] bg-[var(--safe-bg)] border border-[var(--safe-border)] text-[var(--safe)] text-[11.5px] font-semibold cursor-pointer"
                      >
                        <span>Saved</span>
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => resolveCooldown(item.id, "bought")}
                        className="btn-lift btn-lift-surface h-7 px-2.5 rounded-[7px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] text-[11.5px] font-medium cursor-pointer"
                      >
                        <span>Bought</span>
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

          {/* Collapsible Annual Impact Disclosure */}
          <details className="editorial-card group overflow-hidden">
            <summary className="list-none [&::-webkit-details-marker]:hidden px-4 py-3.5 flex items-center justify-between gap-2 cursor-pointer select-none">
              <span className="text-[14px] font-semibold text-[var(--ink-primary)]">
                Annual impact
              </span>
              <span className="inline-flex items-center gap-2 shrink-0">
                <span className="tabular-nums text-[12.5px] font-semibold text-[var(--danger)]">
                  {formatINRCompact(tenYearSipLostInr)}
                </span>
                <ChevronDown
                  className="h-4 w-4 text-[var(--ink-muted)] transition-transform duration-200 group-open:rotate-180"
                  strokeWidth={1.75}
                />
              </span>
            </summary>

            <div className="px-4 pb-4 pt-3 border-t border-[var(--border-hairline)] space-y-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-[12px] font-medium text-[var(--ink-secondary)]">
                    10-year SIP projection
                  </div>
                  <div className="text-[11.5px] text-[var(--ink-muted)]">
                    {formatINR(totalMonthlyLeaksInr * 12)}/yr at 12% p.a.
                  </div>
                </div>
                <span className="tabular-nums text-[16px] font-semibold text-[var(--danger)] shrink-0">
                  {formatINRCompact(tenYearSipLostInr)}
                </span>
              </div>

              <div>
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
                      <span className="text-[var(--ink-muted)]">
                        {bucket.pct}%
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </details>
        </div>
      </section>
    </AppShell>
  );
}
