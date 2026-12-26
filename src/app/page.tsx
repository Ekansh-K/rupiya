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
  type MoneyLeak,
} from "@/types/chupkese";

type QueueFilter = "open" | "disputed" | "recovered";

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

export default function OverviewPage() {
  const {
    language,
    leaks,
    warranties,
    cooldowns,
    resolveCooldown,
    openRecoveryDrawer,
    totalMonthlyLeaksInr,
    tenYearSipLostInr,
    totalMoneyRescuedInr,
  } = useChupkeSe();

  const isEn = language === "en-IN";
  const [filter, setFilter] = useState<QueueFilter>("open");
  const [translatedByLang, setTranslatedByLang] = useState<
    Partial<Record<IndianLanguageCode, Record<string, string>>>
  >({});
  const [showTranslated, setShowTranslated] = useState(true);
  const [isTranslating, setIsTranslating] = useState(false);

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
        color: "#B33A2A",
      },
      {
        id: "overcharges",
        label: "Overcharges",
        pct: Math.round((overcharges / total) * 100),
        color: "#9E5D14",
      },
      {
        id: "cards",
        label: "Card Fees",
        pct: Math.round((cardFees / total) * 100),
        color: "#3A5A40",
      },
    ];
  }, [leaks]);

  const handleTranslateLeaks = async () => {
    if (isEn || isTranslating) return;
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

  return (
    <AppShell title={isEn ? "Overview" : getUiText(language, "navOverview")}>
      {/* Primary Dark Forest Hero Card */}
      <section aria-label="Monthly Leaks">
        <div className="forest-dark-card p-5 sm:p-6">
          <div className="text-[12px] font-medium text-[#A3B18A]">
            {isEn ? "Monthly Leaks" : getUiText(language, "kpiMonthlyLeaks")}
          </div>

          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-display tabular-nums text-[38px] sm:text-[46px] font-semibold tracking-[-0.03em] text-[#F4F2EC] leading-none">
              {formatINR(totalMonthlyLeaksInr)}
            </span>
            <span className="text-[15px] font-medium text-[#A3B18A]">/mo</span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-[#22352B] border border-[#344E41] px-3 py-1 text-[12px] text-[#DAD7CD] tabular-nums">
              10-yr SIP:{" "}
              <span className="ml-1 font-semibold text-[#F2B5AA]">
                {formatINRCompact(tenYearSipLostInr)}
              </span>
            </span>
            <span className="inline-flex items-center rounded-full bg-[#3A5A40]/45 border border-[#588157]/70 px-3 py-1 text-[12px] text-[#DAD7CD] tabular-nums">
              Rescued:{" "}
              <span className="ml-1 font-semibold text-[#F4F2EC]">
                {formatINR(totalMoneyRescuedInr)}
              </span>
            </span>
          </div>

          <div className="mt-5 flex items-center gap-2.5">
            <Link
              href="/xray"
              className="h-9.5 px-4 rounded-[10px] bg-[#DAD7CD] hover:bg-[#EAE7DF] text-[#16221B] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ScanLine className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span>
                {isEn ? "Scan Bill" : getUiText(language, "ctaScanShort")}
              </span>
            </Link>
            <Link
              href="/firewall"
              className="h-9.5 px-4 rounded-[10px] bg-[#22352B] hover:bg-[#344E41] border border-[#3A5A40] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <ShieldAlert
                className="h-3.5 w-3.5 text-[#A3B18A]"
                strokeWidth={1.7}
              />
              <span>
                {isEn ? "Check Spend" : getUiText(language, "navFirewall")}
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <section className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Active Leaks List */}
        <div className="lg:col-span-8 editorial-card overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#D8D5CA] flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-[15px] font-semibold text-[#16221B]">
              {isEn ? "Leaks" : getUiText(language, "leakQueueTitle")}
            </h2>

            <div className="flex items-center gap-2 flex-wrap">
              {!isEn && (
                <button
                  type="button"
                  onClick={handleTranslateLeaks}
                  disabled={isTranslating}
                  className="h-8 px-2.5 rounded-[8px] bg-[#E7F0EE] hover:bg-[#D9E8E4] border border-[#BFD7D2] disabled:opacity-60 text-[#284B45] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                </button>
              )}

              <div
                role="tablist"
                aria-label="Filter leaks"
                className="inline-flex items-center rounded-[9px] bg-[#E9E6DD] p-0.5 border border-[#D8D5CA]"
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
                      className={`px-2.5 py-1 rounded-[7px] text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-[#FDFCF9] text-[#16221B] font-semibold shadow-[0_1px_2px_rgba(22,34,27,0.06)]"
                          : "text-[#3F4F45] hover:text-[#16221B]"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="tabular-nums text-[11px] text-[#68756A]">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {filteredLeaks.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13px] text-[#68756A]">
              No leaks in this view.
            </div>
          ) : (
            <ul className="divide-y divide-[#D8D5CA]">
              {filteredLeaks.map((leak) => {
                const meta = LEAK_CATEGORY_META[leak.category];
                const trapPct = Math.round(
                  (leak.prism?.overchargeOrTrapProb ?? 0.85) * 100
                );
                const isRecovered = leak.status === "recovered";

                return (
                  <li
                    key={leak.id}
                    className="px-4 sm:px-5 py-3.5 hover:bg-[#F4F2EC]/60 transition-colors"
                  >
                    {/* Top Line: Merchant + Category Pill + Amount */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[14px] font-semibold text-[#16221B] truncate">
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
                          isRecovered ? "text-[#3A5A40]" : "text-[#B33A2A]"
                        }`}
                      >
                        {formatINR(leak.amountInr)}
                        {leak.isRecurringMonthly ? "/mo" : ""}
                      </span>
                    </div>

                    {/* Bottom Line: Single-line title + Confidence pill + Recover CTA */}
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <p className="text-[13px] text-[#3F4F45] line-clamp-1 min-w-0">
                        {getDisplayTitle(leak)}
                      </p>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="tabular-nums rounded-[6px] bg-[#E7F0EE] border border-[#BFD7D2] px-1.5 py-0.5 text-[11px] font-medium text-[#284B45]">
                          {trapPct}%
                        </span>

                        <button
                          type="button"
                          onClick={() => openRecoveryDrawer(leak)}
                          className={`h-8 px-3 rounded-[8px] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            isRecovered
                              ? "bg-[#FDFCF9] border border-[#D8D5CA] text-[#3F4F45] hover:text-[#16221B] hover:bg-[#E9E6DD]"
                              : "bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC]"
                          }`}
                        >
                          <span>
                            {isEn ? "Recover" : getUiText(language, "ctaRecover")}
                          </span>
                          <ArrowRight className="h-3 w-3" strokeWidth={1.8} />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Compact Side Rail */}
        <div className="lg:col-span-4 space-y-4">
          {/* Mini Leak Mix Bar */}
          <div className="editorial-card p-4">
            <div
              className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#E9E6DD] gap-[2px]"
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
            <div className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px] text-[#3F4F45]">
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
                  <span className="text-[#68756A]">{bucket.pct}%</span>
                </span>
              ))}
            </div>
          </div>

          {/* Cooldowns */}
          <div className="editorial-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[#16221B]">
                {isEn ? "Cooldowns" : getUiText(language, "cooldownVaultTitle")}
              </h2>
              <Link
                href="/firewall"
                className="text-[12px] font-medium text-[#3A5A40] hover:text-[#16221B] inline-flex items-center gap-0.5"
              >
                <span>Firewall</span>
                <ArrowRight className="h-3 w-3" strokeWidth={1.6} />
              </Link>
            </div>

            {coolingItems.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-[#68756A]">
                No items cooling.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#D8D5CA]">
                {coolingItems.map((item) => (
                  <li
                    key={item.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#16221B] truncate">
                        {item.itemName}
                      </div>
                      <div className="text-[12px] font-semibold tabular-nums text-[#68756A]">
                        {formatINR(item.priceInr)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => resolveCooldown(item.id, "rescued")}
                        className="h-7 px-2.5 rounded-[7px] bg-[#EBF2EA] hover:bg-[#DCE9DA] border border-[#C5D7C2] text-[#3A5A40] text-[11.5px] font-semibold transition-colors cursor-pointer"
                      >
                        Saved
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveCooldown(item.id, "bought")}
                        className="h-7 px-2.5 rounded-[7px] bg-[#FDFCF9] hover:bg-[#E9E6DD] border border-[#D8D5CA] text-[#3F4F45] text-[11.5px] font-medium transition-colors cursor-pointer"
                      >
                        Bought
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Returns */}
          <div className="editorial-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[#16221B]">
                {isEn ? "Returns" : getUiText(language, "warrantyVaultTitle")}
              </h2>
              <span className="tabular-nums text-[12px] text-[#68756A]">
                {warranties.length}
              </span>
            </div>

            {warranties.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-[#68756A]">
                No returns tracked.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#D8D5CA]">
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
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                    >
                      <span className="text-[13px] font-medium text-[#16221B] truncate">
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
