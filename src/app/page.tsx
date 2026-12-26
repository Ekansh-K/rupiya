"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Languages,
  Loader2,
  ScanLine,
  Clock3,
  ChevronRight,
  CreditCard,
  ShoppingBag,
  Repeat2,
  ReceiptText,
  CircleCheck,
  Wallet,
  CalendarDays,
} from "lucide-react";
import { motion } from "motion/react";
import { AppShell } from "@/components/AppShell";
import { useChupkeSe } from "@/lib/store";
import { getUiText } from "@/lib/i18n";
import { formatINR, formatINRCompact } from "@/lib/finance";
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
    recoveredFromLeaksInr,
    rescuedFromCooldownsInr,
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

  const recordedAmount = recoveredFromLeaksInr.toLocaleString("en-IN", {
    style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
  });
  const priority = leaks.find(leak => leak.status === "open");
  return (
    <AppShell title={isEn ? "Overview" : getUiText(language, "navOverview")}
      rightAction={<div className="quick-links">
        <Link className="action secondary" href="/firewall">
          <Clock3 size={17} />{isEn ? "Check spend" : getUiText(language, "navFirewall")}
        </Link>
        <Link className="action" href="/xray">
          <ScanLine size={17} />{isEn ? "Scan bill" : getUiText(language, "ctaScanShort")}
        </Link>
      </div>}>
      <div className="overview-layout">
        <section className="forest-dark-card balance">
          {leaks.length === 0 ? (
            <>
              <h2 className="font-display">Check your first bill</h2>
              <p>Try a sample or scan a receipt to spot extra charges.</p>
              <Link className="action" href="/xray"><ScanLine size={18} />Open scanner</Link>
            </>
          ) : (
            <>
              <p className="hero-label">{isEn ? "Monthly charges to review" : getUiText(language, "kpiMonthlyLeaks")}</p>
              <h2 className="font-display tabular-nums">{formatINR(totalMonthlyLeaksInr)}
                <span> / month</span>
              </h2>
              {priority ? (
                <button className="review-next" onClick={() => openRecoveryDrawer(priority)}>
                  <span>{isEn ? "Review" : getUiText(language, "ctaRecover")} {priority.merchant}</span>
                  <ArrowRight size={18} />
                </button>
              ) : <p>{counts.disputed ? "Waiting on disputed charges" : "All charges reviewed"}</p>}
            </>
          )}
        </section>
        <section className="editorial-card outcomes" aria-label="Outcomes">
          <div><span className="tile-icon"><Wallet size={21} /></span>
            <div>Recorded recoveries<strong>{recordedAmount}</strong></div>
          </div>
          <div><span className="tile-icon warm"><CircleCheck size={21} /></span>
            <div>Purchases skipped<strong>{formatINR(rescuedFromCooldownsInr)}</strong></div>
          </div>
        </section>
      </div>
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

      <div className="overview-layout lower">
        <section className="editorial-card queue">
          <div className="queue-header">
            <div className="queue-tabs" role="group" aria-label="Primary queue view">
              {mainTabs.map(tab => (
                <button key={tab.id} aria-pressed={mainTab === tab.id} onClick={() => setMainTab(tab.id)}>
                  {tab.label} <span>{tab.count}</span>
                </button>
              ))}
            </div>
            {mainTab === "leaks" && <div className="flex items-center gap-2 flex-wrap">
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

              <select className="field-select" aria-label="Filter leaks" value={filter}
                onChange={e => setFilter(e.target.value as QueueFilter)}>
                {filterTabs.map(tab => <option key={tab.id} value={tab.id}>{tab.label} ({tab.count})</option>)}
              </select>
            </div>}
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
                {filteredLeaks.map(leak => {
                  const Icon = leak.category === "upi_autopay_trap" ? Repeat2
                    : leak.category === "credit_card_fee" ? CreditCard
                    : leak.category === "dark_pattern_fee" ? ShoppingBag : ReceiptText;
                  return (
                    <li key={leak.id}>
                      <button className="charge-row" onClick={() => openRecoveryDrawer(leak)}>
                        <span className={Icon === ShoppingBag ? "tile-icon warm" : "tile-icon"}><Icon size={21} /></span>
                        <span className="charge-name">{leak.merchant}</span>
                        <span className="charge-value">{formatINR(leak.amountInr)}{leak.isRecurringMonthly && "/mo"}</span>
                        <span className="charge-note">{getDisplayTitle(leak)}</span>
                        <ChevronRight size={17} />
                      </button>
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
                <li key={txn.id}>
                  <button className="charge-row" disabled={!txn.isLeak}
                    onClick={() => openRecoveryDrawer(resolveLeakForTransaction(txn, leaks))}>
                    <span className="tile-icon"><ReceiptText size={20} /></span>
                    <span className="charge-name">{txn.merchant}</span>
                    <span className="charge-value">{formatINR(txn.amountInr)}</span>
                    <span className="charge-note">{txn.date} · {txn.category} · {txn.paymentRail}</span>
                    {txn.isLeak && <ChevronRight size={17} />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="rail">
          {/* Cooldowns */}
          <div className="editorial-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                <Clock3 size={18} />{isEn ? "On hold" : getUiText(language, "cooldownVaultTitle")}
              </h2>
              <Link
                href="/firewall"
                className="text-[12px] font-medium text-[var(--safe)] hover:text-[var(--ink-primary)] inline-flex items-center gap-0.5 transition-colors"
              >
                <span>View all</span>
                <ArrowRight className="h-3 w-3" strokeWidth={1.6} />
              </Link>
            </div>

            {coolingItems.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-[var(--ink-muted)]">
                No purchases on hold.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                {coolingItems.map((item) => (
                  <li
                    key={item.id}
                    className="py-2.5 first:pt-0 last:pb-0 held-item"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium text-[var(--ink-primary)]">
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
                        Skip purchase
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
                <CalendarDays size={18} />{isEn ? "Returns" : getUiText(language, "warrantyVaultTitle")}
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
                      <span className="text-[14px] font-medium text-[var(--ink-primary)]">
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
          {leaks.length > 0 && <details className="editorial-card breakdown">
            <summary>Annual impact</summary>
            {leakBreakdown.map(bucket => (
              <div key={bucket.id} className="mix-bar">
                <span>{bucket.label}</span>
                <div><i style={{ width: bucket.pct + "%", background: bucket.color }} /></div>
                <span>{bucket.pct}%</span>
              </div>
            ))}
            <p>Recurring charges over 12 months, plus one-time fees.</p>
            <p>At an assumed 12% annual return, investing {formatINR(totalMonthlyLeaksInr)} monthly for 10 years could grow to {formatINRCompact(tenYearSipLostInr)}.</p>
          </details>}
        </aside>
      </div>
    </AppShell>
  );
}
