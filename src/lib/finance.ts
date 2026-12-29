import type {
  FirewallDiscussionStyle,
  FirewallPersonaId,
  FirewallRebuttalStyle,
  LeakCategory,
} from "@/types/chupkese";

export function formatINR(amount: number): string {
  const rounded = Math.round(amount*100)/100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0, maximumFractionDigits: 2,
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
  bill_overcharge: { label: "Bill Overcharge", shortLabel: "Possible overcharge", tone: "danger" },
  illegal_service_charge: { label: "Service charge to check", shortLabel: "Service charge", tone: "warn" },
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
    role: "Work hours and investment growth",
    speaker: "shubh_enhi_banking",
    toneHint: "Speak like a razor-sharp Indian Chartered Accountant friend who breaks every purchase into work hours, opportunity cost, and hypothetical investment growth.",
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
  {
    id: "best_friend", name: "Best Friend", hindiTag: "Casual",
    role: "An honest second opinion", speaker: "shubh_enhi_ads",
    toneHint: "Talk like a close friend. Ask a helpful question if you need more context. Never assume what they own or whether an item is on sale.",
    sampleQuote: "Would you still want these tomorrow?",
  },
  {
    id: "coach", name: "Savings Coach", hindiTag: "Practical",
    role: "A plan for your goal", speaker: "pooja_gu_conversational",
    toneHint: "Be practical and encouraging. Suggest one realistic way to fit the purchase into their savings plan.",
    sampleQuote: "How about setting aside a little each month?",
  },
];

export interface DiscussionStyleOption {
  id: FirewallDiscussionStyle;
  label: string;
  shortLabel: string;
  description: string;
  matchedPersona: FirewallPersonaId;
}

export const DISCUSSION_STYLE_OPTIONS: DiscussionStyleOption[] = [
  {
    id: "firm_disapproval",
    label: "Firm disapproval",
    shortLabel: "Firm & direct",
    description: "Call me out bluntly when I'm rationalizing an impulse buy.",
    matchedPersona: "indian_papa",
  },
  {
    id: "cold_numbers",
    label: "Hard numbers & math",
    shortLabel: "Numbers first",
    description: "Break it into work hours, hidden fees & potential investment growth.",
    matchedPersona: "ruthless_ca",
  },
  {
    id: "gentle_pause",
    label: "Calm perspective",
    shortLabel: "Gentle pause",
    description: "Talk me down without guilt and help me sleep on it.",
    matchedPersona: "elder_sister",
  },
];

export interface RebuttalStyleOption {
  id: FirewallRebuttalStyle;
  label: string;
  shortLabel: string;
  description: string;
}

export const REBUTTAL_STYLE_OPTIONS: RebuttalStyleOption[] = [
  {
    id: "challenge_excuses",
    label: "Push back hard",
    shortLabel: "Challenge excuses",
    description: "Shut down fake-sale urgency and don't let me rationalize.",
  },
  {
    id: "show_math",
    label: "Counter with math",
    shortLabel: "Opportunity cost",
    description: "Turn every comeback into rupees & days added to my goal.",
  },
  {
    id: "calm_questions",
    label: "Reflective questions",
    shortLabel: "Calm check-in",
    description: "Ask grounding questions to test if I'll still want it in 48h.",
  },
];

/**
 * Deterministically maps behavioral discussion & rebuttal preferences
 * to the best-fitting Firewall voice persona.
 */
export function resolveFirewallPersonaFromPreferences(
  discussionStyle?: FirewallDiscussionStyle,
  rebuttalStyle?: FirewallRebuttalStyle
): FirewallPersonaId {
  if (discussionStyle === "firm_disapproval") return "indian_papa";
  if (discussionStyle === "cold_numbers") return "ruthless_ca";
  if (discussionStyle === "gentle_pause") return "elder_sister";

  if (rebuttalStyle === "show_math") return "ruthless_ca";
  if (rebuttalStyle === "calm_questions") return "elder_sister";
  return "indian_papa";
}

export function getPersonaConfig(id?: FirewallPersonaId): FirewallPersonaConfig {
  return (
    FIREWALL_PERSONAS.find((p) => p.id === id) ?? FIREWALL_PERSONAS[0]
  );
}

/**
 * Builds concrete behavioral coaching instructions injected into Sarvam 105B
 * based on how the user asked to be spoken to and rebutted during setup.
 */
export function getRebuttalPromptDirective(
  discussionStyle?: FirewallDiscussionStyle,
  rebuttalStyle?: FirewallRebuttalStyle
): string {
  const discussionMap: Record<FirewallDiscussionStyle, string> = {
    firm_disapproval:
      "The user explicitly chose FIRM DISAPPROVAL — be unapologetically blunt, cut through weak justifications immediately, and express clear disapproval of impulsive spending.",
    cold_numbers:
      "The user explicitly chose HARD NUMBERS & MATH — lead with crisp financial logic, work-hour cost, opportunity cost, and compounding math rather than lecturing.",
    gentle_pause:
      "The user explicitly chose CALM PERSPECTIVE — stay warm, empathetic, and zero-guilt while guiding them toward a calm pause before spending.",
  };

  const rebuttalMap: Record<FirewallRebuttalStyle, string> = {
    challenge_excuses:
      "Rebuttal strategy: Firmly dismantle every excuse or discount-sale rationalization the user brings up without letting them off the hook.",
    show_math:
      "Rebuttal strategy: Counter every excuse by anchoring back to concrete rupees, work hours, and how many days it delays their savings goal.",
    calm_questions:
      "Rebuttal strategy: Gently counter with a sharp reflective question (e.g., whether they'd still buy it at full price 48 hours from now) that lets them talk themselves out of it.",
  };

  const parts: string[] = [];
  if (discussionStyle && discussionMap[discussionStyle]) {
    parts.push(discussionMap[discussionStyle]);
  }
  if (rebuttalStyle && rebuttalMap[rebuttalStyle]) {
    parts.push(rebuttalMap[rebuttalStyle]);
  }
  return parts.join(" ");
}
