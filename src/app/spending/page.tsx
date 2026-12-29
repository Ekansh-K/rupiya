"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { History } from "@/components/History";
import { useChupkeSe } from "@/lib/store";
import { day, ledger } from "@/lib/ledger";
import { getUiText } from "@/lib/i18n";
import { formatINR } from "@/lib/finance";

export default function SpendingPage() {
  const { language, transactions, familyEntries, profile, updateProfile } =
    useChupkeSe();
  const today = day();
  const current = today.slice(0, 7);
  const [period, setPeriod] = useState("");
  const totals = new Map<string, number>();
  for (const row of ledger(transactions, familyEntries)) {
    if (!row.date || row.date > today) continue;
    const month = row.date.slice(0, 7);
    totals.set(month, (totals.get(month) ?? 0) + row.amountInr);
  }
  function label(id: string, short = false) {
    return new Date(id + "-01").toLocaleDateString(language, {
      month: short ? "short" : "long",
      year: short ? undefined : "numeric",
      timeZone: "Asia/Kolkata",
    });
  }
  const months = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(current + "-01");
    start.setUTCMonth(start.getUTCMonth() - i);
    const id = start.toISOString().slice(0, 7);
    return { id, amount: totals.get(id) ?? 0 };
  });
  const maximum = Math.max(1, ...months.map((m) => m.amount));
  const selected = period || current;
  const options = [
    ...new Set([...months.map((m) => m.id), ...totals.keys(), selected]),
  ]
    .sort()
    .reverse();
  return (
    <AppShell
      title={getUiText(language, "ctaOpenFirewall")}
      rightAction={
        <button
          className="w-12 grid place-items-center rounded-full bg-[var(--bg-surface)]"
          aria-label={profile.hideAmounts ? "Show amounts" : "Hide amounts"}
          onClick={() => updateProfile({ hideAmounts: !profile.hideAmounts })}
        >
          {profile.hideAmounts ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      }
    >
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <div className="grid gap-4">
          <section className="forest-dark-card p-5">
            <div className="text-sm">{getUiText(language, "recorded")}</div>
            <div className="font-display text-[40px] font-semibold tabular-nums">
              {formatINR(totals.get(selected) ?? 0)}
            </div>
            <div>
              {label(selected)}
              {selected === current && " · Month to date"}
            </div>
          </section>
          <section className="paper py-4">
            <h2>Last six months</h2>
            {months.map(({ id, amount }) => (
              <button
                key={id}
                aria-label={label(id) + " " + formatINR(amount)}
                aria-pressed={period === id}
                onClick={() => setPeriod(period === id ? "" : id)}
                className="flex w-full items-center gap-3 text-left tabular-nums rounded-xl px-2 aria-pressed:bg-[var(--bg-well)]"
              >
                <span className="w-12">{label(id, true)}</span>
                <span className="flex-1 rounded-full h-2 bg-[var(--border-hairline)]">
                  <span
                    className="block rounded-full h-full bg-[var(--ink-secondary)]"
                    style={{ width: (amount / maximum) * 100 + "%" }}
                  />
                </span>
                <strong>{formatINR(amount)}</strong>
              </button>
            ))}
          </section>
        </div>
        <div className="min-w-0">
          <select
            className="paper w-full"
            aria-label="Activity month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="">All months</option>
            {options.map((id) => (
              <option value={id} key={id}>
                {label(id)} · {formatINR(totals.get(id) ?? 0)}
              </option>
            ))}
          </select>
          <History key={period} period={period} />
        </div>
      </div>
    </AppShell>
  );
}
