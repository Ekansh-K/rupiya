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
      return "bg-[#FBF0EE] text-[#B33A2A] border-[#EFCBC5]";
    case "warn":
      return "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]";
    case "prism":
      return "bg-[#E7F0EE] text-[#284B45] border-[#BFD7D2]";
  }
}

function getStatusPillClasses(status: LeakStatus): string {
  switch (status) {
    case "recovered":
      return "bg-[#EBF2EA] text-[#3A5A40] border-[#C5D7C2]";
    case "disputed":
      return "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]";
    default:
      return "bg-[#E9E6DD] text-[#3F4F45] border-[#D8D5CA]";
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

  const coolingTotalInr = useMemo(
    () => coolingItems.reduce((sum, item) => sum + item.priceInr, 0),
    [coolingItems]
  );

  const rescuedCooldownsCount = useMemo(
    () => cooldowns.filter((item) => item.status === "rescued").length,
    [cooldowns]
  );

  const soonestReturnDays = useMemo(() => {
    const activeReturns = warranties
      .map((w) => w.daysLeftReturn)
      .filter((d) => d > 0);
    return activeReturns.length > 0 ? Math.min(...activeReturns) : null;
  }, [warranties]);

  // Breakdown of active (open/disputed) leaks across 3 clean earth-toned buckets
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
          color: "#B33A2A",
        },
        {
          id: "dark_patterns",
          label: "Dark Patterns & Overcharges",
          amount: darkPatternsAndBills,
          pct: Math.round((darkPatternsAndBills / total) * 100),
          color: "#9E5D14",
        },
        {
          id: "cards",
          label: "Card Fees & Unclaimed",
          amount: cardFeesAndUnclaimed,
          pct: Math.round((cardFeesAndUnclaimed / total) * 100),
          color: "#3A5A40",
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
      {/* Row 1 — Deep Forest Dark Verdict Hero Card */}
      <section aria-label="Rupiya Financial Verdict">
        <div className="forest-dark-card relative overflow-hidden p-5 sm:p-6 lg:p-7">
          {/* Subtle Botanical Canopy Glow */}
          <div
            className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#588157]/15 blur-3xl"
            aria-hidden="true"
          />

          {/* Top Eyebrow + Inline Money Rescued Sage Badge */}
          <div className="relative flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full bg-[#A3B18A]"
                aria-hidden="true"
              />
              <span className="text-[10.5px] uppercase tracking-[0.11em] font-medium text-[#A3B18A]">
                Rupiya{" "}
                <span className="font-devanagari normal-case tracking-normal text-[11.5px] text-[#DAD7CD]">
                  रुपया
                </span>{" "}
                · Active Audit Verdict
              </span>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full bg-[#3A5A40]/45 border border-[#588157]/70 px-3 py-1">
              <span className="text-[11px] font-medium text-[#DAD7CD]">
                {getUiText(language, "kpiMoneyRescued")}
              </span>
              <span className="font-mono tabular-nums text-[12.5px] font-semibold text-[#F4F2EC]">
                {formatINR(totalMoneyRescuedInr)}
              </span>
            </div>
          </div>

          {/* Hero Dual Verdict Numbers */}
          <div className="relative mt-5 grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-8 sm:divide-x sm:divide-[#344E41]">
            <div>
              <div className="text-[11px] uppercase tracking-[0.09em] font-medium text-[#A3B18A]/90">
                {getUiText(language, "kpiMonthlyLeaks")}
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-display tabular-nums text-[34px] sm:text-[42px] font-semibold tracking-[-0.03em] text-[#F4F2EC] leading-none">
                  {formatINR(totalMonthlyLeaksInr)}
                </span>
                <span className="font-mono text-[14px] text-[#A3B18A]">
                  /mo
                </span>
              </div>
              <p className="mt-2 font-mono tabular-nums text-[12px] text-[#DAD7CD]/75">
                {formatINR(totalMonthlyLeaksInr * 12)}/yr silent drain ·{" "}
                {openLeaksCount} open
              </p>
            </div>

            <div className="sm:pl-8 pt-4 sm:pt-0 border-t border-[#344E41] sm:border-t-0">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.09em] font-medium text-[#A3B18A]/90">
                <TrendingUp
                  className="h-3.5 w-3.5 text-[#F2B5AA]"
                  strokeWidth={1.7}
                />
                <span>{getUiText(language, "kpiSipLost")}</span>
              </div>
              <div className="mt-2 font-display tabular-nums text-[32px] sm:text-[42px] font-semibold tracking-[-0.03em] text-[#F2B5AA] leading-none">
                {formatINRCompact(tenYearSipLostInr)}
              </div>
              <p className="mt-2 text-[12px] text-[#DAD7CD]/75">
                Compounded Nifty 50 SIP wealth lost @ 12% p.a.
              </p>
            </div>
          </div>

          {/* Mobile-Friendly Quick Action Strip inside Hero */}
          <div className="relative mt-5 pt-4 border-t border-[#344E41] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <Link
              href="/xray"
              className="h-10 sm:h-9 px-4 rounded-[10px] bg-[#DAD7CD] hover:bg-[#EAE7DF] text-[#16221B] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ScanLine className="h-4 w-4" strokeWidth={1.75} />
              <span>{getUiText(language, "ctaScanBill")}</span>
            </Link>
            <Link
              href="/firewall"
              className="h-10 sm:h-9 px-4 rounded-[10px] bg-[#22352B] hover:bg-[#344E41] border border-[#3A5A40] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldAlert className="h-4 w-4 text-[#A3B18A]" strokeWidth={1.7} />
              <span>{getUiText(language, "ctaOpenFirewall")}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Row 2 — Clean Hairline Stat Tiles (#FDFCF9) */}
      <section
        aria-label="Key Audit Metrics"
        className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {/* Tile 1: Money Rescued */}
        <div className="editorial-card p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
              {getUiText(language, "kpiMoneyRescued")}
            </span>
            <span
              className="h-2 w-2 rounded-full bg-[#3A5A40] shrink-0"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2.5">
            <div className="font-mono tabular-nums text-[20px] sm:text-[23px] font-semibold tracking-[-0.02em] text-[#3A5A40] leading-none">
              {formatINR(totalMoneyRescuedInr)}
            </div>
            <p className="mt-1.5 tabular-nums text-[11.5px] text-[#3F4F45]">
              {counts.recovered} plugged · {rescuedCooldownsCount} skipped
            </p>
          </div>
        </div>

        {/* Tile 2: Actionable Leaks */}
        <div className="editorial-card p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
              {getUiText(language, "kpiOpenLeaks")}
            </span>
            <span className="rounded-[5px] bg-[#E7F0EE] border border-[#BFD7D2] px-1.5 py-0.5 text-[9.5px] font-mono font-medium text-[#284B45]">
              PRISM
            </span>
          </div>
          <div className="mt-2.5">
            <div className="font-mono tabular-nums text-[20px] sm:text-[23px] font-semibold tracking-[-0.02em] text-[#16221B] leading-none">
              {openLeaksCount}
              <span className="text-[12px] font-sans font-normal text-[#68756A] ml-1.5">
                open
              </span>
            </div>
            <p className="mt-1.5 font-mono tabular-nums text-[11.5px] text-[#68756A]">
              +{formatINR(totalOneTimeOpenInr)} one-time
            </p>
          </div>
        </div>

        {/* Tile 3: Cooldown Vault */}
        <div className="editorial-card p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
              48h Cooldown
            </span>
            <Clock
              className="h-3.5 w-3.5 text-[#9E5D14] shrink-0"
              strokeWidth={1.6}
            />
          </div>
          <div className="mt-2.5">
            <div className="font-mono tabular-nums text-[20px] sm:text-[23px] font-semibold tracking-[-0.02em] text-[#9E5D14] leading-none">
              {coolingItems.length}
              <span className="text-[12px] font-sans font-normal text-[#68756A] ml-1.5">
                paused
              </span>
            </div>
            <p className="mt-1.5 font-mono tabular-nums text-[11.5px] text-[#68756A]">
              {formatINR(coolingTotalInr)} urge locked
            </p>
          </div>
        </div>

        {/* Tile 4: Return & Warranty Shield */}
        <div className="editorial-card p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
              Warranty Vault
            </span>
            <ShieldCheck
              className="h-3.5 w-3.5 text-[#3A5A40] shrink-0"
              strokeWidth={1.6}
            />
          </div>
          <div className="mt-2.5">
            <div className="font-mono tabular-nums text-[20px] sm:text-[23px] font-semibold tracking-[-0.02em] text-[#16221B] leading-none">
              {warranties.length}
              <span className="text-[12px] font-sans font-normal text-[#68756A] ml-1.5">
                tracked
              </span>
            </div>
            <p className="mt-1.5 font-mono tabular-nums text-[11.5px] text-[#68756A]">
              {soonestReturnDays !== null
                ? `${soonestReturnDays}d soonest return`
                : "All in warranty"}
            </p>
          </div>
        </div>
      </section>

      {/* Optional 1-Click Mayura Leak Translator when a non-English Indian language is active */}
      {language !== "en-IN" && (
        <section className="mt-4">
          <div className="rounded-[12px] bg-[#E7F0EE] border border-[#BFD7D2] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Languages
                className="h-4 w-4 text-[#284B45] shrink-0"
                strokeWidth={1.6}
              />
              <p className="text-[12.5px] text-[#284B45]">
                {hasTranslationForCurrentLang && showTranslated
                  ? `Showing leak queue in ${activeLang.nativeName} via Sarvam Mayura.`
                  : `Translate leak titles & evidence summaries live into ${activeLang.nativeName} via Sarvam Mayura.`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {translateError && (
                <span className="text-[11.5px] text-[#B33A2A]">
                  {translateError}
                </span>
              )}
              <button
                type="button"
                onClick={handleTranslateLeaks}
                disabled={isTranslating}
                className="h-8 px-3 rounded-[8px] bg-[#284B45] hover:bg-[#1E3A35] disabled:opacity-60 text-[#FDFCF9] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {isTranslating ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      strokeWidth={1.8}
                    />
                    <span>Translating…</span>
                  </>
                ) : hasTranslationForCurrentLang ? (
                  <>
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>
                      {showTranslated
                        ? "Show English"
                        : `Show ${activeLang.nativeName}`}
                    </span>
                  </>
                ) : (
                  <>
                    <Languages className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>Translate Leaks</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Row 3 — Main 12-Col Grid */}
      <section className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left (8 cols): Exception-First Leak Queue */}
        <div className="lg:col-span-8 editorial-card overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-[#D8D5CA] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[#16221B]">
                {getUiText(language, "leakQueueTitle")}
              </h2>
              <p className="text-[12px] text-[#68756A] mt-0.5">
                Ranked by Sarvam Prism trap confidence &amp; annualized rupee drain
              </p>
            </div>

            {/* Clean Status Filter Pills */}
            <div
              role="tablist"
              aria-label="Filter leaks by status"
              className="inline-flex items-center rounded-[10px] bg-[#E9E6DD] p-0.5 border border-[#D8D5CA] overflow-x-auto max-w-full"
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
                    className={`px-2.5 py-1.5 rounded-[8px] text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "bg-[#FDFCF9] text-[#16221B] font-semibold shadow-[0_1px_2px_rgba(22,34,27,0.06)]"
                        : "text-[#3F4F45] hover:text-[#16221B]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono tabular-nums text-[11px] text-[#68756A]">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {filteredLeaks.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="mx-auto h-10 w-10 rounded-full bg-[#EBF2EA] border border-[#C5D7C2] inline-flex items-center justify-center text-[#3A5A40]">
                <ShieldCheck className="h-5 w-5" strokeWidth={1.6} />
              </div>
              <p className="mt-3 text-[14px] font-medium text-[#16221B]">
                No leaks in this view
              </p>
              <p className="mt-1 text-[12.5px] text-[#68756A]">
                Switch filter tabs or scan a new bank statement / checkout bill in X-Ray.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#D8D5CA]">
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
                    className="px-4 sm:px-5 py-4 hover:bg-[#F4F2EC]/65 transition-colors"
                  >
                    {/* Top Row: Category + Merchant + Date + Status */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium ${getCategoryBadgeClasses(
                            meta.tone
                          )}`}
                        >
                          {meta.shortLabel}
                        </span>
                        <span className="text-[13px] font-semibold text-[#16221B]">
                          {leak.merchant}
                        </span>
                        <span className="text-[11.5px] text-[#68756A] font-mono tabular-nums">
                          {leak.detectedDate}
                        </span>
                      </div>

                      {leak.status !== "open" && (
                        <span
                          className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium capitalize ${getStatusPillClasses(
                            leak.status
                          )}`}
                        >
                          {leak.status}
                        </span>
                      )}
                    </div>

                    {/* Title, Summary & Monospace Evidence */}
                    <div className="mt-2">
                      <h3 className="text-[15px] font-semibold text-[#16221B] leading-snug">
                        {copy.title}
                      </h3>
                      <p className="mt-1 text-[13px] text-[#3F4F45] leading-relaxed">
                        {copy.summary}
                      </p>
                      <div className="mt-2.5 rounded-[8px] bg-[#E9E6DD]/75 border border-[#D8D5CA] px-3 py-2 font-mono text-[11.5px] text-[#3F4F45] overflow-x-auto">
                        {leak.evidenceSnippet}
                      </div>
                    </div>

                    {/* Bottom Strip: Prism Calibrated Probability + Drain + Vasooli CTA */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-2 rounded-[7px] bg-[#E7F0EE] border border-[#BFD7D2] px-2.5 py-1">
                          <span className="font-mono tabular-nums text-[11.5px] font-medium text-[#284B45]">
                            Prism: {trapPct}% trap
                          </span>
                          <span
                            className="h-1.5 w-11 rounded-full bg-[#BFD7D2] overflow-hidden inline-block"
                            aria-hidden="true"
                          >
                            <span
                              className="block h-full rounded-full bg-[#284B45]"
                              style={{
                                width: `${Math.min(100, Math.max(8, trapPct))}%`,
                              }}
                            />
                          </span>
                        </div>
                        <span className="hidden sm:inline text-[11.5px] text-[#68756A] truncate max-w-[230px]">
                          {leak.indianRuleHint}
                        </span>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto sm:ml-auto pt-1 sm:pt-0">
                        <div className="text-left sm:text-right">
                          <div
                            className={`font-mono tabular-nums text-[15px] font-semibold leading-tight ${
                              isRecovered ? "text-[#3A5A40]" : "text-[#B33A2A]"
                            }`}
                          >
                            {formatINR(leak.amountInr)}
                            {leak.isRecurringMonthly ? "/mo" : ""}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-[#68756A]">
                            {leak.isRecurringMonthly
                              ? `${formatINR(leak.annualizedDrainInr)}/yr`
                              : "one-time"}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openRecoveryDrawer(leak)}
                          className={`h-9.5 px-3.5 rounded-[9px] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                            isRecovered
                              ? "bg-[#FDFCF9] border border-[#D8D5CA] text-[#3F4F45] hover:text-[#16221B] hover:bg-[#E9E6DD]"
                              : "bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC]"
                          }`}
                        >
                          <span>{getUiText(language, "ctaRecover")}</span>
                          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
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
            <div className="text-[10.5px] uppercase tracking-[0.09em] font-medium text-[#68756A]">
              10-Year Leak-to-SIP Reality
            </div>
            <h2 className="mt-1 font-display text-[17px] font-semibold tracking-[-0.015em] text-[#16221B]">
              Where silent leaks go
            </h2>

            {/* Earth-Tuned Category Breakdown Bar */}
            <div
              className="mt-4 h-2.5 w-full rounded-full overflow-hidden flex bg-[#E9E6DD] gap-[2px]"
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
                  <span className="flex items-center gap-2 min-w-0 text-[#3F4F45]">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: bucket.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{bucket.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[#16221B] shrink-0">
                    {formatINR(bucket.amount)}
                    <span className="text-[#68756A] ml-1.5 text-[11px]">
                      {bucket.pct}%
                    </span>
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-[10px] bg-[#E9E6DD]/80 border border-[#D8D5CA] p-3.5">
              <div className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
                10-Yr Compounded Wealth Cost @ 12%
              </div>
              <div className="mt-1 font-display tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[#B33A2A]">
                {formatINR(tenYearSipLostInr)}
              </div>
              <p className="mt-1 text-[11.5px] text-[#3F4F45]">
                Opportunity cost of{" "}
                <span className="font-mono tabular-nums font-medium text-[#16221B]">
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
                  className="h-4 w-4 text-[#9E5D14]"
                  strokeWidth={1.6}
                />
                <h2 className="font-display text-[16px] font-semibold text-[#16221B]">
                  {getUiText(language, "cooldownVaultTitle")}
                </h2>
              </div>
              <Link
                href="/firewall"
                className="text-[12px] font-medium text-[#3A5A40] hover:text-[#16221B] inline-flex items-center gap-0.5"
              >
                <span>Firewall</span>
                <ArrowRight className="h-3 w-3" strokeWidth={1.6} />
              </Link>
            </div>

            {coolingItems.length === 0 ? (
              <div className="mt-3 rounded-[10px] bg-[#F4F2EC] border border-[#D8D5CA] p-3 text-[12.5px] text-[#3F4F45]">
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
                      className="rounded-[10px] bg-[#F4F2EC] border border-[#D8D5CA] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#16221B] truncate">
                            {item.itemName}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-[5px] bg-[#FAF3E6] border border-[#EAD4B0] px-1.5 py-0.5 font-mono tabular-nums text-[10.5px] font-medium text-[#9E5D14]">
                              {hoursLeft}h left
                            </span>
                            <span className="rounded-[5px] bg-[#E7F0EE] border border-[#BFD7D2] px-1.5 py-0.5 font-mono tabular-nums text-[10.5px] font-medium text-[#284B45]">
                              Prism {regretPct}% regret
                            </span>
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-[13.5px] font-semibold text-[#16221B] shrink-0">
                          {formatINR(item.priceInr)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => resolveCooldown(item.id, "rescued")}
                          className="h-9 px-2 rounded-[8px] bg-[#EBF2EA] hover:bg-[#DCE9DA] border border-[#C5D7C2] text-[#3A5A40] text-[11.5px] font-semibold font-mono tabular-nums transition-colors cursor-pointer"
                        >
                          Didn&apos;t Buy (+{formatINRCompact(item.priceInr)})
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveCooldown(item.id, "bought")}
                          className="h-9 px-2 rounded-[8px] bg-[#FDFCF9] hover:bg-[#E9E6DD] border border-[#D8D5CA] text-[#3F4F45] text-[11.5px] font-medium transition-colors cursor-pointer"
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
                  className="h-4 w-4 text-[#3A5A40]"
                  strokeWidth={1.6}
                />
                <h2 className="font-display text-[16px] font-semibold text-[#16221B]">
                  {getUiText(language, "warrantyVaultTitle")}
                </h2>
              </div>
              <span className="font-mono tabular-nums text-[11.5px] text-[#68756A]">
                {warranties.length} tracked
              </span>
            </div>

            {warranties.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-[#68756A]">
                Scan an invoice in X-Ray to auto-track return &amp; warranty deadlines.
              </p>
            ) : (
              <ul className="mt-3.5 divide-y divide-[#D8D5CA]">
                {warranties.map((warranty) => {
                  const closed = warranty.daysLeftReturn <= 0;
                  const urgent = !closed && warranty.daysLeftReturn <= 3;
                  const soon = !closed && warranty.daysLeftReturn <= 7;
                  const badgeClasses = closed
                    ? "bg-[#E9E6DD] text-[#68756A] border-[#D8D5CA]"
                    : urgent
                      ? "bg-[#FBF0EE] text-[#B33A2A] border-[#EFCBC5]"
                      : soon
                        ? "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]"
                        : "bg-[#EBF2EA] text-[#3A5A40] border-[#C5D7C2]";

                  return (
                    <li
                      key={warranty.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#16221B] truncate">
                          {warranty.productName}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-[#68756A] flex items-center gap-1.5 flex-wrap">
                          <span>{warranty.merchant}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {formatINR(warranty.amountInr)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#68756A] font-mono tabular-nums">
                          Warranty until {warranty.warrantyUntil}
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-[6px] border px-2 py-0.5 font-mono tabular-nums text-[11px] font-medium ${badgeClasses}`}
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
