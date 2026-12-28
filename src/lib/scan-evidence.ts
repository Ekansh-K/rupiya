import type { MoneyLeak, XRayScanResult } from "@/types/chupkese";
import { lumpSumToSipValue, monthlyLeakToSipValue } from "@/lib/finance";

// Only compare prices that are explicitly labelled in the same excerpt.
export function supportedAmount(category: string, title: string, summary: string, evidence: string, amount: number) {
  if (!Number.isFinite(amount) || amount <= 0) return false;
  const line = evidence.replaceAll(",", "");
  if (category === "illegal_service_charge") {
    const fee = line.match(/(?:service\s+(?:charge|fee)|सेवा शुल्क)(?:\s*\d+(?:\.\d+)?%)?\s*[:=-]?\s*(?:Rs\.?|INR|₹)?\s*(\d+(?:\.\d+)?)(?![\d.%])/i);
    return !!fee && Math.round(Number(fee[1])) === amount;
  }
  if (category === "dark_pattern_fee" && /\b(?:disc|discount)\b/i.test(line) && !/\b(?:fee|charge|surcharge|add-on)\b/i.test(line)) return false;
  if (category !== "bill_overcharge") return true;
  if (!/\bMRP\b|maximum retail price/i.test(title + " " + summary + " " + line)) {
    // A product price or a discount alone does not establish an extra charge.
    const amounts = (line.match(/\d+(?:\.\d+)?/g) ?? []).filter(n => Math.round(Number(n)) === amount);
    if (/duplicat|twice/i.test(title + " " + summary)) return amounts.length >= 2;
    return amounts.length > 0 && /\b(?:overcharge|excess charge|consumables?|gloves?|syringes?|PPE|drapes?|packaging fee)\b/i.test(line);
  }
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
