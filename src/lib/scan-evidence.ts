import type { MoneyLeak, XRayScanResult } from "@/types/chupkese";
import { lumpSumToSipValue, monthlyLeakToSipValue } from "@/lib/finance";

// Only compare prices that are explicitly labelled in the same excerpt.
export function supportedAmount(category: string, title: string, summary: string, evidence: string, amount: number) {
  if (!Number.isFinite(amount) || amount <= 0) return false;
  if (category === "illegal_service_charge") {
    return /service\s+(?:charge|fee)|सेवा शुल्क/i.test(evidence) &&
      (evidence.match(/[0-9][0-9,]*(?:\.\d+)?/g) ?? []).some(n => Math.round(Number(n.replaceAll(",", ""))) === amount);
  }
  if (category !== "bill_overcharge" || !/\bMRP\b|maximum retail price/i.test(title + " " + summary)) return true;
  const line = evidence.replaceAll(",", "");
  const mrp = line.match(/(?:\bMRP\b|maximum retail price)\s*[:=-]?\s*(?:Rs\.?|INR|₹)?\s*(\d+(?:\.\d+)?)/i);
  const billed = line.match(/(?:billed(?: price)?|charged|selling price|sale price)\s*[:=-]?\s*(?:Rs\.?|INR|₹)?\s*(\d+(?:\.\d+)?)/i);
  return !!mrp && !!billed && Math.round(Number(billed[1]) - Number(mrp[1])) === amount;
}

export function hasSupportedAmount(leak: MoneyLeak) {
  return supportedAmount(leak.category, leak.title, leak.summary, leak.evidenceSnippet, leak.amountInr);
}

// Recheck older scans for display without rewriting the saved receipt.
export function reviewScan(scan: XRayScanResult) {
  const leaks = scan.leaks.filter(hasSupportedAmount);
  if (leaks.length === scan.leaks.length) return scan;
  let monthly = 0;
  let once = 0;
  for (const leak of leaks) {
    if (leak.isRecurringMonthly) monthly += leak.amountInr;
    else once += leak.amountInr;
  }
  return {
    ...scan, leaks, totalMonthlyLeakInr: monthly, totalOneTimeRecoverableInr: once,
    tenYearSipLostInr: monthlyLeakToSipValue(monthly) + lumpSumToSipValue(once),
  };
}
