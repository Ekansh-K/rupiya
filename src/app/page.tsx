"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Clock,
  Languages,
  Loader2,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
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
  type IndianLanguageCode,
  type LeakStatus,
  type MoneyLeak,
} from "@/types/chupkese";

type QueueFilter = "open" | "disputed" | "recovered" | "all";

interface TranslatedLeakCopy {
  title: string;
  summary: string;
}

function getCategoryBadgeClasses(tone: "danger" | "warn" | "prism"): string {
  switch (tone) {
    case "danger":
      return "bg-[#FDF2F0] text-[#C43B2B] border-[#F5D0CA]";
    case "warn":
      return "bg-[#FEF7EC] text-[#B5670E] border-[#F5DEC0]";
    case "prism":
      return "bg-[#F0F2FB] text-[#2E3A8C] border-[#D4DBF5]";
  }
}

function getStatusPillClasses(status: LeakStatus): string {
  switch (status) {
    case "recovered":
      return "bg-[#EEF8F4] text-[#0E7A5F] border-[#C4E7DB]";
    case "disputed":
      return "bg-[#FEF7EC] text-[#B5670E] border-[#F5DEC0]";
    default:
      return "bg-[#F3F1EC] text-[#56534D] border-[#E6E3DC]";
  }
}

function getHoursRemaining(unlocksAt: string): number {
  const diffMs = new Date(unlocksAt).getTime() - Date.now();
  return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
}

export default function OverviewPage() {
  const {
    language,
    leaks,
    warranties,
    cooldowns,
    resolveCooldown,
    openRecoveryDrawer,
    totalMonthlyLeaksInr,
    totalOneTimeOpenInr,
    tenYearSipLostInr,
    totalMoneyRescuedInr,
    openLeaksCount,
  } = useChupkeSe();

  const [filter, setFilter] = useState<QueueFilter>("open");
  const [translatedByLang, setTranslatedByLang] = useState<
    Partial<Record<IndianLanguageCode, Record<string, TranslatedLeakCopy>>>
  >({});
  const [showTranslated, setShowTranslated] = useState(true);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);

  const activeLang =
    SUPPORTED_LANGUAGES.find((item) => item.code === language) ??
    SUPPORTED_LANGUAGES[0];

  const currentLangTranslations = translatedByLang[language];
  const hasTranslationForCurrentLang =
    language !== "en-IN" &&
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
    return { open, disputed, recovered, all: leaks.length };
  }, [leaks]);

  const filteredLeaks = useMemo(() => {
    if (filter === "all") return leaks;
    return leaks.filter((leak) => leak.status === filter);
  }, [leaks, filter]);

  const coolingItems = useMemo(
    () => cooldowns.filter((item) => item.status === "cooling"),
    [cooldowns]
  );

  const rescuedCooldownsCount = useMemo(
    () => cooldowns.filter((item) => item.status === "rescued").length,
    [cooldowns]
  );

  // Breakdown of active (open/disputed) leaks across 3 clean editorial buckets
  const leakBreakdown = useMemo(() => {
    const activeLeaks = leaks.filter(
      (l) => l.status === "open" || l.status === "disputed"
    );
    let autopayAndSubs = 0;
    let darkPatternsAndBills = 0;
    let cardFeesAndUnclaimed = 0;

    for (const leak of activeLeaks) {
      const annual = leak.isRecurringMonthly
        ? leak.annualizedDrainInr
        : leak.amountInr;
      if (
        leak.category === "upi_autopay_trap" ||
        leak.category === "zombie_subscription"
      ) {
        autopayAndSubs += annual;
      } else if (
        leak.category === "dark_pattern_fee" ||
        leak.category === "bill_overcharge" ||
        leak.category === "illegal_service_charge"
      ) {
        darkPatternsAndBills += annual;
      } else {
        cardFeesAndUnclaimed += annual;
      }
    }

    const total = Math.max(
      1,
      autopayAndSubs + darkPatternsAndBills + cardFeesAndUnclaimed
    );

    return {
      totalRaw: autopayAndSubs + darkPatternsAndBills + cardFeesAndUnclaimed,
      buckets: [
        {
          id: "autopay",
          label: "AutoPay & Zombie Subs",
          amount: autopayAndSubs,
          pct: Math.round((autopayAndSubs / total) * 100),
          color: "#C43B2B",
        },
        {
          id: "dark_patterns",
          label: "Dark Patterns & Overcharges",
          amount: darkPatternsAndBills,
          pct: Math.round((darkPatternsAndBills / total) * 100),
          color: "#B5670E",
        },
        {
          id: "cards",
          label: "Card Fees & Unclaimed",
          amount: cardFeesAndUnclaimed,
          pct: Math.round((cardFeesAndUnclaimed / total) * 100),
          color: "#2E3A8C",
        },
      ],
    };
  }, [leaks]);

  const handleTranslateLeaks = async () => {
    if (language === "en-IN" || isTranslating) return;
    if (hasTranslationForCurrentLang) {
      setShowTranslated((prev) => !prev);
      return;
    }

    setIsTranslating(true);
    setTranslateError(null);
    try {
      const targetLeaks = leaks.slice(0, 12);
      const texts = targetLeaks.map((leak) => `${leak.title}\n---\n${leak.summary}`);

      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          texts,
          targetLanguage: language,
          sourceLanguage: "en-IN",
        }),
      });
      if (!res.ok) {
        const errPayload = await res.json().catch(() => null);
        throw new Error(errPayload?.error || `Translation failed (${res.status})`);
      }

      const data = (await res.json()) as { translations?: string[] };
      const translations = Array.isArray(data.translations) ? data.translations : [];

      const translatedEntries = targetLeaks.map((leak, idx) => {
        const out = translations[idx] ?? texts[idx];
        const parts = out.split(/\n?---\n?/);
        return [
          leak.id,
          {
            title: (parts[0] || leak.title).trim(),
            summary: (parts[1] || leak.summary).trim(),
          },
        ] as const;
      });

      setTranslatedByLang((prev) => ({
        ...prev,
        [language]: Object.fromEntries(translatedEntries),
      }));
      setShowTranslated(true);
    } catch (err) {
      setTranslateError(
        err instanceof Error
          ? err.message
          : "Could not translate leaks via Mayura right now."
      );
    } finally {
      setIsTranslating(false);
    }
  };

  const getDisplayCopy = (leak: MoneyLeak): TranslatedLeakCopy => {
    if (
      language !== "en-IN" &&
      showTranslated &&
      currentLangTranslations?.[leak.id]
    ) {
      return currentLangTranslations[leak.id];
    }
    return { title: leak.title, summary: leak.summary };
  };

  const filterTabs: { id: QueueFilter; label: string; count: number }[] = [
    { id: "open", label: "Open", count: counts.open },
    { id: "disputed", label: "Disputed", count: counts.disputed },
    { id: "recovered", label: "Recovered", count: counts.recovered },
    { id: "all", label: "All", count: counts.all },
  ];

  return (
    <AppShell
      title={getUiText(language, "navOverview")}
      subtitle={getUiText(language, "verdictHeadline")}
    >
      {/* Row 1 — Verdict Row (4 Editorial KPI Cards) */}
      <section
        aria-label="Financial Verdict Summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
      >
        {/* KPI 1: Monthly Silent Leaks */}
        <div className="editorial-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
              {getUiText(language, "kpiMonthlyLeaks")}
            </span>
            <span
              className="h-2 w-2 rounded-full bg-[#C43B2B] shrink-0"
              aria-hidden="true"
            />
          </div>
          <div className="mt-3">
            <div className="font-mono tabular-nums text-[22px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[#141413] leading-none">
              {formatINR(totalMonthlyLeaksInr)}
              <span className="text-[13px] font-normal text-[#8A867D] ml-0.5">
                /mo
              </span>
            </div>
            <p className="mt-2 font-mono tabular-nums text-[12px] text-[#8A867D]">
              {formatINR(totalMonthlyLeaksInr * 12)}/yr silent drain
            </p>
          </div>
        </div>

        {/* KPI 2: 10-Yr SIP Wealth Lost */}
        <div className="editorial-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
              {getUiText(language, "kpiSipLost")}
            </span>
            <TrendingUp
              className="h-3.5 w-3.5 text-[#C43B2B] shrink-0"
              strokeWidth={1.5}
            />
          </div>
          <div className="mt-3">
            <div className="font-mono tabular-nums text-[22px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[#C43B2B] leading-none">
              {formatINRCompact(tenYearSipLostInr)}
            </div>
            <p className="mt-2 text-[12px] text-[#8A867D]">
              If invested in Nifty 50 SIP (12%)
            </p>
          </div>
        </div>

        {/* KPI 3: Money Rescued */}
        <div className="editorial-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
              {getUiText(language, "kpiMoneyRescued")}
            </span>
            <span
              className="h-2 w-2 rounded-full bg-[#0E7A5F] shrink-0"
              aria-hidden="true"
            />
          </div>
          <div className="mt-3">
            <div className="font-mono tabular-nums text-[22px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[#0E7A5F] leading-none">
              {formatINR(totalMoneyRescuedInr)}
            </div>
            <p className="mt-2 tabular-nums text-[12px] text-[#56534D]">
              {counts.recovered} plugged · {rescuedCooldownsCount} skipped
            </p>
          </div>
        </div>

        {/* KPI 4: Actionable Leaks */}
        <div className="editorial-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
              {getUiText(language, "kpiOpenLeaks")}
            </span>
            <span className="rounded-[4px] bg-[#F0F2FB] border border-[#D4DBF5] px-1.5 py-0.5 text-[10px] font-mono font-medium text-[#2E3A8C]">
              PRISM
            </span>
          </div>
          <div className="mt-3">
            <div className="font-mono tabular-nums text-[22px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[#141413] leading-none">
              {openLeaksCount}
              <span className="text-[13px] font-sans font-normal text-[#8A867D] ml-1.5">
                open
              </span>
            </div>
            <p className="mt-2 font-mono tabular-nums text-[12px] text-[#8A867D]">
              +{formatINR(totalOneTimeOpenInr)} one-time recoverable
            </p>
          </div>
        </div>
      </section>

      {/* Row 2 — Quick Action Bar + Optional Mayura Translation Strip */}
      <section aria-label="Quick Actions" className="mt-5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Link
            href="/xray"
            className="editorial-card px-4 py-3.5 flex items-center justify-between gap-3 hover:border-[#D3CFC5] transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="h-9 w-9 shrink-0 rounded-[8px] bg-[#F3F1EC] border border-[#E6E3DC] inline-flex items-center justify-center text-[#141413]">
                <ScanLine className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[#141413] truncate">
                  Bill &amp; Statement X-Ray
                </div>
                <div className="text-[12px] text-[#8A867D] truncate">
                  Audit bank PDFs, quick-commerce carts &amp; SMS via Doc AI + Prism
                </div>
              </div>
            </div>
            <ArrowRight
              className="h-4 w-4 text-[#8A867D] group-hover:text-[#141413] group-hover:translate-x-0.5 transition-all shrink-0"
              strokeWidth={1.5}
            />
          </Link>

          <Link
            href="/firewall"
            className="editorial-card px-4 py-3.5 flex items-center justify-between gap-3 hover:border-[#D3CFC5] transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="h-9 w-9 shrink-0 rounded-[8px] bg-[#FEF7EC] border border-[#F5DEC0] inline-flex items-center justify-center text-[#B5670E]">
                <ShieldAlert className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[#141413] truncate">
                  {getUiText(language, "ctaOpenFirewall")}
                </div>
                <div className="text-[12px] text-[#8A867D] truncate">
                  Talk to Strict Papa, CA Dost, or Didi before buying · Saaras + Bulbul
                </div>
              </div>
            </div>
            <ArrowRight
              className="h-4 w-4 text-[#8A867D] group-hover:text-[#141413] group-hover:translate-x-0.5 transition-all shrink-0"
              strokeWidth={1.5}
            />
          </Link>
        </div>

        {/* 1-Click Mayura Leak Translator when a non-English Indian language is active */}
        {language !== "en-IN" && (
          <div className="rounded-[10px] bg-[#F0F2FB] border border-[#D4DBF5] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Languages
                className="h-4 w-4 text-[#2E3A8C] shrink-0"
                strokeWidth={1.5}
              />
              <p className="text-[12.5px] text-[#2E3A8C]">
                {hasTranslationForCurrentLang && showTranslated
                  ? `Showing leak queue in ${activeLang.nativeName} via Sarvam Mayura.`
                  : `Translate leak titles & evidence summaries live into ${activeLang.nativeName} via Sarvam Mayura.`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {translateError && (
                <span className="text-[11.5px] text-[#C43B2B]">
                  {translateError}
                </span>
              )}
              <button
                type="button"
                onClick={handleTranslateLeaks}
                disabled={isTranslating}
                className="h-8 px-3 rounded-[7px] bg-[#2E3A8C] hover:bg-[#232D70] disabled:opacity-60 text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {isTranslating ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      strokeWidth={1.75}
                    />
                    <span>Translating…</span>
                  </>
                ) : hasTranslationForCurrentLang ? (
                  <>
                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>
                      {showTranslated
                        ? "Show English"
                        : `Show ${activeLang.nativeName}`}
                    </span>
                  </>
                ) : (
                  <>
                    <Languages className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Translate Leaks</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Row 3 — Main 12-Col Grid */}
      <section className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left (8 cols): Exception-First Leak Queue */}
        <div className="lg:col-span-8 editorial-card overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-[#E6E3DC] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#141413]">
                {getUiText(language, "leakQueueTitle")}
              </h2>
              <p className="text-[12px] text-[#8A867D] mt-0.5">
                Ranked by Sarvam Prism trap confidence &amp; annualized rupee drain
              </p>
            </div>

            {/* Clean Status Filter Pills */}
            <div
              role="tablist"
              aria-label="Filter leaks by status"
              className="inline-flex items-center rounded-[8px] bg-[#F3F1EC] p-0.5 border border-[#E6E3DC]"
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
                    className={`px-2.5 py-1 rounded-[6px] text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? "bg-white text-[#141413] font-medium shadow-[0_1px_2px_rgba(20,20,19,0.04)]"
                        : "text-[#56534D] hover:text-[#141413]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono tabular-nums text-[11px] text-[#8A867D]">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {filteredLeaks.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="mx-auto h-10 w-10 rounded-full bg-[#EEF8F4] border border-[#C4E7DB] inline-flex items-center justify-center text-[#0E7A5F]">
                <ShieldCheck className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <p className="mt-3 text-[14px] font-medium text-[#141413]">
                No leaks in this view
              </p>
              <p className="mt-1 text-[12.5px] text-[#8A867D]">
                Switch filter tabs or scan a new bank statement / checkout bill in X-Ray.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E6E3DC]">
              {filteredLeaks.map((leak) => {
                const meta = LEAK_CATEGORY_META[leak.category];
                const copy = getDisplayCopy(leak);
                const trapPct = Math.round(
                  (leak.prism?.overchargeOrTrapProb ?? 0.85) * 100
                );
                const isRecovered = leak.status === "recovered";

                return (
                  <li
                    key={leak.id}
                    className="px-4 sm:px-5 py-4 hover:bg-[#FAF9F6]/70 transition-colors"
                  >
                    {/* Top Row: Category + Merchant + Date + Status */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center rounded-[5px] border px-2 py-0.5 text-[11px] font-medium ${getCategoryBadgeClasses(
                            meta.tone
                          )}`}
                        >
                          {meta.shortLabel}
                        </span>
                        <span className="text-[13px] font-semibold text-[#141413]">
                          {leak.merchant}
                        </span>
                        <span className="text-[11.5px] text-[#8A867D] font-mono tabular-nums">
                          {leak.detectedDate}
                        </span>
                      </div>

                      {leak.status !== "open" && (
                        <span
                          className={`inline-flex items-center rounded-[5px] border px-2 py-0.5 text-[11px] font-medium capitalize ${getStatusPillClasses(
                            leak.status
                          )}`}
                        >
                          {leak.status}
                        </span>
                      )}
                    </div>

                    {/* Title, Summary & Monospace Evidence */}
                    <div className="mt-2">
                      <h3 className="text-[14.5px] font-medium text-[#141413] leading-snug">
                        {copy.title}
                      </h3>
                      <p className="mt-1 text-[13px] text-[#56534D] leading-relaxed">
                        {copy.summary}
                      </p>
                      <div className="mt-2 rounded-[6px] bg-[#F3F1EC] border border-[#E6E3DC] px-2.5 py-1.5 font-mono text-[11.5px] text-[#56534D] overflow-x-auto">
                        {leak.evidenceSnippet}
                      </div>
                    </div>

                    {/* Bottom Strip: Prism Calibrated Probability + Drain + Vasooli CTA */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-2 rounded-[6px] bg-[#F0F2FB] border border-[#D4DBF5] px-2.5 py-1">
                          <span className="font-mono tabular-nums text-[11.5px] font-medium text-[#2E3A8C]">
                            Prism: {trapPct}% trap
                          </span>
                          <span
                            className="h-1.5 w-11 rounded-full bg-[#D4DBF5] overflow-hidden inline-block"
                            aria-hidden="true"
                          >
                            <span
                              className="block h-full rounded-full bg-[#2E3A8C]"
                              style={{ width: `${Math.min(100, Math.max(8, trapPct))}%` }}
                            />
                          </span>
                        </div>
                        <span className="hidden sm:inline text-[11.5px] text-[#8A867D] truncate max-w-[240px]">
                          {leak.indianRuleHint}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 ml-auto">
                        <div className="text-right">
                          <div
                            className={`font-mono tabular-nums text-[14.5px] font-semibold leading-tight ${
                              isRecovered ? "text-[#0E7A5F]" : "text-[#C43B2B]"
                            }`}
                          >
                            {formatINR(leak.amountInr)}
                            {leak.isRecurringMonthly ? "/mo" : ""}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-[#8A867D]">
                            {leak.isRecurringMonthly
                              ? `${formatINR(leak.annualizedDrainInr)}/yr`
                              : "one-time"}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openRecoveryDrawer(leak)}
                          className={`h-8 px-3 rounded-[7px] text-[12.5px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
                            isRecovered
                              ? "bg-white border border-[#E6E3DC] text-[#56534D] hover:text-[#141413] hover:bg-[#F3F1EC]"
                              : "bg-[#141413] hover:bg-[#2A2927] text-white"
                          }`}
                        >
                          <span>{getUiText(language, "ctaRecover")}</span>
                          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right (4 cols): Wealth & Protection Rail */}
        <div className="lg:col-span-4 space-y-5">
          {/* Card 1: 10-Year Leak-to-SIP Reality Card */}
          <div className="editorial-card p-5">
            <div className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
              10-Year Leak-to-SIP Reality
            </div>
            <h2 className="mt-1 text-[15px] font-semibold tracking-[-0.015em] text-[#141413]">
              Where silent leaks go
            </h2>

            {/* Minimalist Horizontal Category Breakdown Bar */}
            <div
              className="mt-4 h-2.5 w-full rounded-full overflow-hidden flex bg-[#F3F1EC] gap-[2px]"
              role="img"
              aria-label="Annual leak breakdown by category"
            >
              {leakBreakdown.buckets.map((bucket) =>
                bucket.pct > 0 ? (
                  <div
                    key={bucket.id}
                    style={{
                      width: `${bucket.pct}%`,
                      backgroundColor: bucket.color,
                    }}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                    title={`${bucket.label}: ${formatINR(bucket.amount)}/yr (${bucket.pct}%)`}
                  />
                ) : null
              )}
            </div>

            <ul className="mt-3.5 space-y-2">
              {leakBreakdown.buckets.map((bucket) => (
                <li
                  key={bucket.id}
                  className="flex items-center justify-between gap-2 text-[12.5px]"
                >
                  <span className="flex items-center gap-2 min-w-0 text-[#56534D]">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: bucket.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{bucket.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[#141413] shrink-0">
                    {formatINR(bucket.amount)}
                    <span className="text-[#8A867D] ml-1.5 text-[11px]">
                      {bucket.pct}%
                    </span>
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-[8px] bg-[#F3F1EC] border border-[#E6E3DC] p-3">
              <div className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
                10-Yr Compounded Wealth Cost @ 12%
              </div>
              <div className="mt-1 font-mono tabular-nums text-[20px] font-semibold tracking-[-0.02em] text-[#C43B2B]">
                {formatINR(tenYearSipLostInr)}
              </div>
              <p className="mt-1 text-[11.5px] text-[#56534D]">
                Opportunity cost of{" "}
                <span className="font-mono tabular-nums font-medium text-[#141413]">
                  {formatINR(totalMonthlyLeaksInr)}/mo
                </span>{" "}
                instead of a Nifty 50 SIP.
              </p>
            </div>
          </div>

          {/* Card 2: 48-Hour Cooldown Vault */}
          <div className="editorial-card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock
                  className="h-4 w-4 text-[#B5670E]"
                  strokeWidth={1.5}
                />
                <h2 className="text-[14.5px] font-semibold text-[#141413]">
                  {getUiText(language, "cooldownVaultTitle")}
                </h2>
              </div>
              <Link
                href="/firewall"
                className="text-[12px] font-medium text-[#56534D] hover:text-[#141413] inline-flex items-center gap-0.5"
              >
                <span>Firewall</span>
                <ArrowRight className="h-3 w-3" strokeWidth={1.5} />
              </Link>
            </div>

            {coolingItems.length === 0 ? (
              <div className="mt-3 rounded-[8px] bg-[#FAF9F6] border border-[#E6E3DC] p-3 text-[12.5px] text-[#56534D]">
                No impulse items cooling right now. Test a purchase in the Voice
                Impulse Firewall.
              </div>
            ) : (
              <ul className="mt-3.5 space-y-3">
                {coolingItems.map((item) => {
                  const hoursLeft = getHoursRemaining(item.unlocksAt);
                  const regretPct = Math.round(item.regretProbability * 100);
                  return (
                    <li
                      key={item.id}
                      className="rounded-[9px] bg-[#FAF9F6] border border-[#E6E3DC] p-3 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-[#141413] truncate">
                            {item.itemName}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-[4px] bg-[#FEF7EC] border border-[#F5DEC0] px-1.5 py-0.5 font-mono tabular-nums text-[10.5px] font-medium text-[#B5670E]">
                              {hoursLeft}h left
                            </span>
                            <span className="rounded-[4px] bg-[#F0F2FB] border border-[#D4DBF5] px-1.5 py-0.5 font-mono tabular-nums text-[10.5px] font-medium text-[#2E3A8C]">
                              Prism {regretPct}% regret
                            </span>
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-[13.5px] font-semibold text-[#141413] shrink-0">
                          {formatINR(item.priceInr)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => resolveCooldown(item.id, "rescued")}
                          className="h-8 px-2 rounded-[7px] bg-[#EEF8F4] hover:bg-[#DFF2EB] border border-[#C4E7DB] text-[#0E7A5F] text-[11.5px] font-medium font-mono tabular-nums transition-colors cursor-pointer"
                        >
                          Didn&apos;t Buy (+{formatINRCompact(item.priceInr)})
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveCooldown(item.id, "bought")}
                          className="h-8 px-2 rounded-[7px] bg-white hover:bg-[#F3F1EC] border border-[#E6E3DC] text-[#56534D] text-[11.5px] font-medium transition-colors cursor-pointer"
                        >
                          Bought
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Card 3: Warranty & Return Countdown Vault */}
          <div className="editorial-card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-4 w-4 text-[#0E7A5F]"
                  strokeWidth={1.5}
                />
                <h2 className="text-[14.5px] font-semibold text-[#141413]">
                  {getUiText(language, "warrantyVaultTitle")}
                </h2>
              </div>
              <span className="font-mono tabular-nums text-[11.5px] text-[#8A867D]">
                {warranties.length} tracked
              </span>
            </div>

            {warranties.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-[#8A867D]">
                Scan an invoice in X-Ray to auto-track return &amp; warranty deadlines.
              </p>
            ) : (
              <ul className="mt-3.5 divide-y divide-[#E6E3DC]">
                {warranties.map((warranty) => {
                  const closed = warranty.daysLeftReturn <= 0;
                  const urgent = !closed && warranty.daysLeftReturn <= 3;
                  const soon = !closed && warranty.daysLeftReturn <= 7;
                  const badgeClasses = closed
                    ? "bg-[#F3F1EC] text-[#8A867D] border-[#E6E3DC]"
                    : urgent
                      ? "bg-[#FDF2F0] text-[#C43B2B] border-[#F5D0CA]"
                      : soon
                        ? "bg-[#FEF7EC] text-[#B5670E] border-[#F5DEC0]"
                        : "bg-[#EEF8F4] text-[#0E7A5F] border-[#C4E7DB]";

                  return (
                    <li
                      key={warranty.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#141413] truncate">
                          {warranty.productName}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-[#8A867D] flex items-center gap-1.5 flex-wrap">
                          <span>{warranty.merchant}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {formatINR(warranty.amountInr)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#8A867D] font-mono tabular-nums">
                          Warranty until {warranty.warrantyUntil}
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-[5px] border px-2 py-0.5 font-mono tabular-nums text-[11px] font-medium ${badgeClasses}`}
                      >
                        {closed
                          ? "In warranty"
                          : `${warranty.daysLeftReturn}d return`}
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
