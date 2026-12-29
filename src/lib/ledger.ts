import type { ActivityTransaction, FamilyEntry } from "@/types/chupkese";

export function day(value: string | Date = new Date()) {
  if (typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value))
    return value;
  const time = new Date(value).getTime();
  return Number.isFinite(time)
    ? new Date(time + 330 * 60000).toISOString().slice(0, 10)
    : "";
}
export function weekStart(today = day(), offset = 0) {
  const date = new Date(today);
  date.setUTCDate(
    date.getUTCDate() - ((date.getUTCDay() + 6) % 7) + 7 * offset,
  );
  return date.toISOString().slice(0, 10);
}
export function total(items: { amountInr: number }[]) {
  return items.reduce((sum, item) => sum + item.amountInr, 0);
}
export function ledger(
  transactions: ActivityTransaction[],
  entries: FamilyEntry[],
) {
  return [
    ...transactions.map((t) => ({
      ...t,
      date: day(t.date),
      member: "Self",
      family: false,
    })),
    ...entries.map((e) => ({
      id: e.id,
      merchant: e.englishSummary || e.rawTranscript,
      amountInr: e.amountInr,
      category: e.category,
      date: day(e.createdAt),
      member: e.memberName,
      family: true,
      source: "Expense",
      note: e.rawTranscript,
      attachment: e.attachment,
      receiptText: e.receiptText,
      splitWith: e.splitWith,
      leakId: undefined,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}
export type Row = ReturnType<typeof ledger>[number];
