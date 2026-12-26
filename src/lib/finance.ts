import type { FirewallPersonaId, LeakCategory } from "@/types/chupkese";

export function formatINR(amount: number): string {
  const rounded = Math.round(amount);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(rounded);
}

export function formatINRCompact(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  if (abs >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return formatINR(amount);
}

/**
 * Future Value of a monthly SIP at 12% annual return compounded monthly for N years.
 * FV = P * [((1 + r)^n - 1) / r] * (1 + r)
 */
export function monthlyLeakToSipValue(monthlyAmountInr: number, years = 10, annualRate = 0.12): number {
  if (monthlyAmountInr <= 0) return 0;
  const r = annualRate / 12;
  const n = years * 12;
  const fv = monthlyAmountInr * (((Math.pow(1 + r, n) - 1) / r) * (1 + r));
  return Math.round(fv);
}

/**
 * Future Value of a one-time lump sum invested at 12% CAGR for N years.
 */
export function lumpSumToSipValue(amountInr: number, years = 10, annualRate = 0.12): number {
  if (amountInr <= 0) return 0;
  return Math.round(amountInr * Math.pow(1 + annualRate, years));
}

export function calcWorkHours(priceInr: number, monthlyIncomeInr: number, monthlyWorkHours = 176): number {
  const hourly = Math.max(100, monthlyIncomeInr / Math.max(40, monthlyWorkHours));
  return Number((priceInr / hourly).toFixed(1));
}

export function calcGoalDelayDays(priceInr: number, monthlyIncomeInr: number): number {
  // Assume 25% of monthly income goes toward savings goals
  const dailySavings = Math.max(50, (monthlyIncomeInr * 0.25) / 30);
  return Math.max(1, Math.round(priceInr / dailySavings));
}

export const LEAK_CATEGORY_META: Record<
  LeakCategory,
  { label: string; shortLabel: string; tone: "danger" | "warn" | "prism" }
> = {
  upi_autopay_trap: { label: "UPI AutoPay Trap", shortLabel: "AutoPay Trap", tone: "danger" },
  zombie_subscription: { label: "Zombie Subscription", shortLabel: "Zombie Sub", tone: "danger" },
  dark_pattern_fee: { label: "Dark-Pattern Fee", shortLabel: "Dark Pattern", tone: "warn" },
  credit_card_fee: { label: "Credit Card Hidden Fee", shortLabel: "Card Fee", tone: "danger" },
  bill_overcharge: { label: "Bill Overcharge", shortLabel: "Overcharge", tone: "danger" },
  illegal_service_charge: { label: "Illegal Service Charge", shortLabel: "CCPA Violation", tone: "warn" },
  missed_tax_reimbursement: { label: "Unclaimed Tax / Benefit", shortLabel: "Unclaimed", tone: "prism" },
};

export interface FirewallPersonaConfig {
  id: FirewallPersonaId;
  name: string;
  hindiTag: string;
  role: string;
  speaker: string;
  toneHint: string;
  sampleQuote: string;
}

export const FIREWALL_PERSONAS: FirewallPersonaConfig[] = [
  {
    id: "indian_papa",
    name: "Indian Papa",
    hindiTag: "Strict",
    role: "Blunt, allergic to fake sales",
    speaker: "ashok_hi_character",
    toneHint: "Speak like a witty, grounded Indian father who loves his child but hates wasteful impulse shopping and fake discounts.",
    sampleQuote: "50% off still means 50% spent.",
  },
  {
    id: "ruthless_ca",
    name: "CA Friend",
    hindiTag: "Math",
    role: "Work hours & 12% SIP math",
    speaker: "shubh_enhi_banking",
    toneHint: "Speak like a razor-sharp Indian Chartered Accountant friend who breaks every purchase into work hours, opportunity cost, and 12% SIP compounding.",
    sampleQuote: "₹7,500 today is ₹23k in 10 years.",
  },
  {
    id: "elder_sister",
    name: "Elder Sister",
    hindiTag: "Calm",
    role: "Warm 48h cooldown nudge",
    speaker: "sanchita_enhi_companion",
    toneHint: "Speak like a warm, supportive Indian elder sister who validates the urge without guilt, then gently suggests parking it in a 48-hour cooldown vault.",
    sampleQuote: "Wait 48 hours, buy guilt-free if you still want it.",
  },
];
