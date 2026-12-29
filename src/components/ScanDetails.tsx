import { useChupkeSe } from "@/lib/store";
import { day } from "@/lib/ledger";
import { useEffect, useRef, useState } from "react";
import { formatINR, LEAK_CATEGORY_META } from "@/lib/finance";
import { daysUntilReturn } from "@/lib/returns";
import type { MoneyLeak, WarrantyItem } from "@/types/chupkese";

const checks = {
  illegal_service_charge:
    "Check whether a service charge was added without your agreement. CCPA stands for Central Consumer Protection Authority. A receipt alone cannot establish a violation.",
  bill_overcharge:
    "Compare the quantity and unit price with the shelf price or printed MRP. Look for duplicate lines. The bill total alone cannot prove an overcharge.",
  dark_pattern_fee:
    "Check whether an extra fee or add-on appeared at checkout without your agreement.",
  upi_autopay_trap:
    "Check the mandate amount and renewal date in your UPI app.",
  zombie_subscription:
    "Check when you last used this subscription and whether it still renews.",
  credit_card_fee:
    "Compare this charge with your card’s fee schedule and waiver conditions.",
  missed_tax_reimbursement:
    "Check whether this expense qualifies under your employer’s policy or tax rules.",
};

export function LeakDetails({ leak }: { leak: MoneyLeak }) {
  const { editRecords, openRecoveryDrawer, updateLeakStatus } = useChupkeSe();
  const save = (patch: Partial<MoneyLeak>) =>
    editRecords((s) => ({
      ...s,
      leaks: s.leaks.map((l) => (l.id === leak.id ? { ...l, ...patch } : l)),
    }));
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="text-xs font-semibold text-[var(--prism)] after:absolute after:inset-0"
        aria-label={"Why was " + leak.merchant + " flagged?"}
        onClick={() => {
          dialog.current?.querySelector("form")?.reset();
          dialog.current?.showModal();
        }}
      >
        Review
      </button>
      <dialog
        ref={dialog}
        aria-label="Charge details"
        className="sheet m-auto max-h-[80dvh] w-[min(24rem,90vw)] space-y-3 overflow-auto rounded-2xl bg-[var(--bg-surface)] p-5 text-sm leading-relaxed text-[var(--ink-primary)] backdrop:bg-black/60"
      >
        <div className="flex justify-between gap-3">
          <strong>
            {leak.merchant} · {formatINR(leak.amountInr)}
          </strong>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <h2 className="font-display text-xl">{leak.title}</h2>
        <p>{leak.summary}</p>
        <p>
          <strong>{LEAK_CATEGORY_META[leak.category].shortLabel}</strong> ·{" "}
          {checks[leak.category]}
        </p>
        <blockquote className="rounded-xl bg-[var(--bg-well)] p-3 wrap-anywhere">
          <div className="mb-1 text-xs">
            {leak.sourceDoc} ·{" "}
            {leak.evidenceMatched
              ? "Matched document text"
              : "Unverified scan text"}
          </div>
          {leak.evidenceSnippet}
        </blockquote>
        <p>
          {leak.isRecurringMonthly
            ? formatINR(leak.amountInr) +
              " × 12 months = " +
              formatINR(leak.amountInr * 12) +
              " if it repeats each month."
            : "Counted once at " + formatINR(leak.amountInr) + "."}
        </p>
        <p className="text-xs text-[var(--ink-secondary)]">
          AI suggested this category. Check the original bill before disputing
          the amount.
        </p>
        <div className="soft">
          Identified ·{" "}
          {leak.reviewed || leak.status !== "open"
            ? "Reviewed"
            : "Awaiting review"}{" "}
          · {leak.status}
          {!!leak.recoveredAmountInr && (
            <p>Refunded {formatINR(leak.recoveredAmountInr)}</p>
          )}
        </div>
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const amount = Number(data.get("amount")),
              category = data.get("category") as MoneyLeak["category"];
            save({
              reviewed: true,
              corrected:
                leak.corrected ||
                amount !== leak.amountInr ||
                category !== leak.category,
              amountInr: amount,
              annualizedDrainInr: amount * (leak.isRecurringMonthly ? 12 : 1),
              category,
              reference: String(data.get("reference")),
              followUp: String(data.get("date")),
            });
            dialog.current?.close();
          }}
        >
          <label>
            Charge (₹)
            <input
              type="number"
              name="amount"
              min={Math.max(1, leak.recoveredAmountInr ?? 0)}
              required
              defaultValue={leak.amountInr}
            />
          </label>
          <label>
            Category
            <select name="category" defaultValue={leak.category}>
              {Object.entries(LEAK_CATEGORY_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.shortLabel}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reference number
            <input name="reference" defaultValue={leak.reference} />
          </label>
          <label>
            Remind me on Home
            <input
              name="date"
              type="date"
              min={day()}
              defaultValue={
                leak.followUp && leak.followUp >= day() ? leak.followUp : ""
              }
            />
          </label>
          <button className="soft">Save review</button>
        </form>
        {leak.status !== "recovered" && (
          <div className="grid gap-2">
            {leak.status !== "dismissed" && (
              <button
                className="solid"
                onClick={() => {
                  dialog.current?.close();
                  openRecoveryDrawer(leak);
                }}
              >
                Recover
              </button>
            )}
            <button
              onClick={() => {
                dialog.current?.close();
                updateLeakStatus(
                  leak.id,
                  leak.status === "dismissed" ? "open" : "dismissed",
                );
              }}
            >
              {leak.status === "dismissed" ? "Reopen" : "Not an issue"}
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}

export function ReturnDetails({ item }: { item: WarrantyItem }) {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    if (!item.returnEvidence) return;
    const refresh = () => setToday(new Date());
    const midnight = 86400000 - ((Date.now() + 330 * 60000) % 86400000);
    const timer = setTimeout(refresh, midnight);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today, item.returnEvidence]);
  const days = item.returnEvidence
    ? daysUntilReturn(item.returnDeadline, today)
    : null;
  return (
    <li className="py-3 text-sm">
      <details>
        <summary className="cursor-pointer">
          {item.productName} ·{" "}
          {days === null
            ? "Check policy"
            : days < 0
              ? "Window ended"
              : days === 0
                ? "Due today"
                : days + "d left"}
        </summary>
        <p className="mt-2 text-[var(--ink-secondary)]">
          {item.sourceDoc} ·{" "}
          {days === null
            ? "No verified return date. Check the seller’s policy."
            : item.returnEvidence +
              " · " +
              item.returnDeadline +
              " minus today’s date in India. Warranty coverage is separate."}
        </p>
      </details>
    </li>
  );
}
