import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  chatComplete,
  extractJsonFromText,
  prismDecide,
  translateMayura,
  type PrismAnswer,
} from "@/lib/sarvam";
import { calcWorkHours } from "@/lib/finance";
import { guardApiRequest, safeErrorResponse } from "@/lib/security";
import {
  SUPPORTED_LANGUAGES,
  type ActivityTransaction,
  type IndianLanguageCode,
  type IngestedSmsEvent,
  type LeakCategory,
  type MoneyLeak,
  type PrismLeakScores,
  type SarvamProductTag,
} from "@/types/chupkese";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_SMS_EVENTS = 25;

const VALID_KINDS: ReadonlyArray<IngestedSmsEvent["kind"]> = [
  "otp_checkout",
  "autopay_leak",
  "debit_leak",
  "failed_upi",
  "routine_debit",
];

const VALID_PAYMENT_RAILS: ReadonlyArray<ActivityTransaction["paymentRail"]> = [
  "UPI",
  "UPI AutoPay",
  "Card",
  "NetBanking",
  "Cash",
];

const VALID_LANGUAGES = new Set<IndianLanguageCode>(
  SUPPORTED_LANGUAGES.map((l) => l.code)
);

const globalForSms = globalThis as typeof globalThis & {
  __rupiyaSmsEvents?: IngestedSmsEvent[];
};

function getSmsBuffer(): IngestedSmsEvent[] {
  if (!globalForSms.__rupiyaSmsEvents) {
    globalForSms.__rupiyaSmsEvents = [];
  }
  return globalForSms.__rupiyaSmsEvents;
}

function pushSmsEvent(event: IngestedSmsEvent): void {
  const buffer = getSmsBuffer();
  buffer.unshift(event);
  if (buffer.length > MAX_SMS_EVENTS) {
    buffer.length = MAX_SMS_EVENTS;
  }
}

function normalizeLanguage(value: unknown): IndianLanguageCode {
  if (
    typeof value === "string" &&
    VALID_LANGUAGES.has(value as IndianLanguageCode)
  ) {
    return value as IndianLanguageCode;
  }
  return "en-IN";
}

function safeNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, value);
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9.-]/g, "");
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return fallback;
}

function safeString(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0.5;
  return Math.max(0, Math.min(1, Number(n.toFixed(4))));
}

function addProduct(list: SarvamProductTag[], tag: SarvamProductTag): void {
  if (!list.includes(tag)) list.push(tag);
}

function extractNoul(answer: PrismAnswer | undefined, fallback: number): number {
  if (answer && answer.type === "noul") return clamp01(answer.noul);
  return fallback;
}

function extractAmountFallback(sms: string): number {
  const currencyMatch = sms.match(
    /(?:₹|rs\.?|inr)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i
  );
  if (currencyMatch) {
    const parsed = Number(currencyMatch[1].replace(/,/g, ""));
    if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed);
  }
  const verbMatch = sms.match(
    /(?:debited|spent|paid|charged|txn|amount)\D{0,16}([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i
  );
  if (verbMatch) {
    const parsed = Number(verbMatch[1].replace(/,/g, ""));
    if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed);
  }
  return 0;
}

function extractOtpFallback(sms: string): string | null {
  const labeled = sms.match(
    /(?:otp|one[\s-]?time[\s-]?password|verification\s*code|passcode)\D{0,15}(\d{4,8})\b/i
  );
  if (labeled) return labeled[1];
  const leading = sms.match(
    /\b(\d{4,8})\b(?=[\s\S]{0,60}(?:is your otp|otp for|do not share|valid for))/i
  );
  if (leading) return leading[1];
  return null;
}

function redactOtpCodes(
  text: string,
  knownOtp?: string | null,
  amountInr?: number
): string {
  let redacted = text
    .replace(
      /(\b(?:otp|one[\s-]?time[\s-]?password|verification\s*code|passcode)\b\D{0,15})\b\d{4,8}\b/gi,
      "$1••••••"
    )
    .replace(
      /\b\d{4,8}\b([\s\S]{0,40}?\b(?:is your otp|is the otp|otp for|one[\s-]?time[\s-]?password|verification\s*code|do not share)\b)/gi,
      "••••••$1"
    );

  if (
    knownOtp &&
    /^\d{4,8}$/.test(knownOtp) &&
    String(amountInr ?? "") !== knownOtp
  ) {
    redacted = redacted.replace(new RegExp(`\\b${knownOtp}\\b`, "g"), "••••••");
  }

  return redacted;
}

function extractRefFallback(sms: string): string {
  const match = sms.match(
    /(?:utr|umrn|mandate(?:\s*id)?|ref(?:\s*no)?|txn(?:\s*id)?)\s*[:#-]?\s*([A-Z0-9]{6,26})/i
  );
  return match ? match[1] : "";
}

function inferKindFallback(
  sms: string,
  otpCode: string | null
): IngestedSmsEvent["kind"] {
  if (
    otpCode ||
    /\b(?:otp|one[\s-]?time[\s-]?password|do not share)\b/i.test(sms)
  ) {
    return "otp_checkout";
  }
  if (
    /\b(?:autopay|auto-pay|mandate|e-mandate|umrn|nach|standing instruction|recurring|renewal|subscription)\b/i.test(
      sms
    )
  ) {
    return "autopay_leak";
  }
  if (
    /\b(?:failed|declined|auto-reversal|pending refund|not credited|reversed)\b/i.test(
      sms
    )
  ) {
    return "failed_upi";
  }
  if (
    /\b(?:annual fee|renewal fee|convenience fee|surcharge|service charge|forex|dcc|late fee|penalty|finance charge|handling fee)\b/i.test(
      sms
    )
  ) {
    return "debit_leak";
  }
  return "routine_debit";
}

function normalizeKind(
  value: unknown,
  fallback: IngestedSmsEvent["kind"]
): IngestedSmsEvent["kind"] {
  if (
    typeof value === "string" &&
    (VALID_KINDS as readonly string[]).includes(value)
  ) {
    return value as IngestedSmsEvent["kind"];
  }
  return fallback;
}

function inferRailFallback(
  sms: string,
  kind: IngestedSmsEvent["kind"]
): ActivityTransaction["paymentRail"] {
  if (kind === "autopay_leak" || /autopay|auto-pay|mandate|umrn/i.test(sms)) {
    return "UPI AutoPay";
  }
  if (/(?:credit|debit)\s*card|visa|mastercard|rupay|card\s*xx\d+/i.test(sms)) {
    return "Card";
  }
  if (/\b(?:neft|rtgs|imps|netbanking)\b/i.test(sms)) {
    return "NetBanking";
  }
  if (/\bcash\b/i.test(sms)) {
    return "Cash";
  }
  return "UPI";
}

function normalizePaymentRail(
  value: unknown,
  fallback: ActivityTransaction["paymentRail"]
): ActivityTransaction["paymentRail"] {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (
      (VALID_PAYMENT_RAILS as readonly string[]).includes(trimmed)
    ) {
      return trimmed as ActivityTransaction["paymentRail"];
    }
    const lower = trimmed.toLowerCase();
    if (lower.includes("autopay") || lower.includes("mandate")) {
      return "UPI AutoPay";
    }
    if (lower.includes("card")) return "Card";
    if (lower.includes("net") || lower.includes("neft") || lower.includes("imps")) {
      return "NetBanking";
    }
    if (lower.includes("cash")) return "Cash";
    if (lower.includes("upi")) return "UPI";
  }
  return fallback;
}

function inferMerchantFallback(sms: string, sender: string): string {
  const patterns = [
    /\b(?:at|to|towards|for)\s+([A-Za-z0-9&.' -]{2,36}?)(?:\s+(?:on|via|ref|utr|valid|for|\(|-|\.|,))/i,
    /\b(?:at|to)\s+([A-Za-z0-9&.' -]{2,32})$/i,
  ];
  for (const pat of patterns) {
    const m = sms.match(pat);
    if (m && m[1].trim().length >= 2) {
      const cleaned = m[1].trim().replace(/^(?:a\/c|upi|txn)\s+/i, "").trim();
      if (cleaned.length >= 2) return cleaned;
    }
  }
  return sender || "Indian Merchant";
}

function clampSummaryWords(text: string, maxWords = 14): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  const words = singleLine.split(" ");
  if (words.length <= maxWords) return singleLine;
  return `${words.slice(0, maxWords).join(" ").replace(/[,;:-]+$/, "")}.`;
}

function defaultRuleHintForKind(kind: IngestedSmsEvent["kind"]): string {
  switch (kind) {
    case "autopay_leak":
      return "RBI e-Mandate / UPI AutoPay: revoke recurring mandate anytime via bank or UPI app";
    case "failed_upi":
      return "RBI TAT Circular: failed UPI debit must auto-reverse in T+1 day or earn ₹100/day penalty";
    case "debit_leak":
      return "RBI / CCPA Consumer Protection Guidelines on hidden fees and unauthorized charges";
    case "otp_checkout":
      return "Impulse Firewall pre-checkout check before entering OTP";
    default:
      return "Routine spend logged automatically for monthly tracking";
  }
}

function mapLeakCategory(
  kind: IngestedSmsEvent["kind"],
  paymentRail: ActivityTransaction["paymentRail"],
  sms: string,
  category: string
): LeakCategory {
  if (kind === "autopay_leak") return "upi_autopay_trap";
  if (kind === "failed_upi") return "bill_overcharge";
  if (
    /\b(?:subscription|ott|netflix|spotify|prime|hotstar|renewal|membership)\b/i.test(
      `${sms} ${category}`
    )
  ) {
    return "zombie_subscription";
  }
  if (paymentRail === "Card") return "credit_card_fee";
  if (/\bservice charge\b/i.test(sms)) return "illegal_service_charge";
  return "dark_pattern_fee";
}

function computeSeverity(
  annualizedDrainInr: number,
  isLeakProb: number
): { score: number; label: PrismLeakScores["severityLabel"] } {
  let score = 1;
  if (annualizedDrainInr >= 6000 || isLeakProb >= 0.9) score = 4;
  else if (annualizedDrainInr >= 2000 || isLeakProb >= 0.78) score = 3;
  else if (annualizedDrainInr >= 500 || isLeakProb >= 0.6) score = 2;

  const label: PrismLeakScores["severityLabel"] =
    score >= 4
      ? "critical"
      : score === 3
        ? "high"
        : score === 2
          ? "medium"
          : "low";
  return { score, label };
}

interface RawParsedSms {
  kind?: unknown;
  merchant?: unknown;
  amountInr?: unknown;
  paymentRail?: unknown;
  category?: unknown;
  summary?: unknown;
  indianRuleHint?: unknown;
  refId?: unknown;
}

const SMS_PARSER_SYSTEM_PROMPT = `You parse Indian bank, UPI, credit card, AutoPay, and checkout OTP SMS messages for Rupiya.
Return ONLY valid JSON with this exact shape:
{
  "kind": "otp_checkout" | "autopay_leak" | "debit_leak" | "failed_upi" | "routine_debit",
  "merchant": "Merchant or platform name",
  "amountInr": 499,
  "paymentRail": "UPI" | "UPI AutoPay" | "Card" | "NetBanking" | "Cash",
  "category": "Short category (Subscriptions, Shopping, Groceries, Transport, Utilities, Banking Fee, Travel, Dining)",
  "summary": "1 concise sentence, max 14 words",
  "indianRuleHint": "Concise Indian rule hint (RBI UPI AutoPay, RBI TAT ₹100/day, CCPA Dark Patterns, or Impulse Check)",
  "refId": "UTR / Mandate / Ref ID if present, else empty string"
}
Rules:
- Use "otp_checkout" for any payment/checkout OTP SMS.
- Use "autopay_leak" for UPI AutoPay, e-Mandate, UMRN, or recurring subscription debits.
- Use "failed_upi" for failed UPI debits awaiting reversal/refund.
- Use "debit_leak" for hidden bank/card/surcharge/renewal/overcharge fees.
- Use "routine_debit" for normal everyday spends (metro, groceries, utilities, kirana).
- Never confuse a 4-6 digit OTP code with amountInr.`;

export async function GET(request: NextRequest) {
  const guard = guardApiRequest(request, {
    bucket: "sms_poll",
    allowExternalWebhook: true,
  });
  if (guard.response) return guard.response;

  const sinceParam = request.nextUrl.searchParams.get("since")?.trim();
  const allEvents = getSmsBuffer();

  if (sinceParam) {
    const sinceMs = Date.parse(sinceParam);
    if (Number.isFinite(sinceMs)) {
      const newer = allEvents.filter(
        (event) => Date.parse(event.receivedAt) > sinceMs
      );
      return NextResponse.json({ events: newer }, { headers: guard.headers });
    }
  }

  return NextResponse.json({ events: allEvents }, { headers: guard.headers });
}

export async function POST(request: NextRequest) {
  const guard = guardApiRequest(request, {
    bucket: "sms_ingest",
    maxBodyBytes: 16 * 1024,
    allowExternalWebhook: true,
  });
  if (guard.response) return guard.response;

  try {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400, headers: guard.headers }
      );
    }

    const sms = safeString(body.sms ?? body.message ?? body.text).slice(
      0,
      1000
    );
    if (!sms) {
      return NextResponse.json(
        { error: "Missing required `sms` text payload." },
        { status: 400 }
      );
    }

    const sender = safeString(body.sender, "BANK-SMS");
    const monthlyIncomeInr = Math.max(
      10000,
      safeNumber(body.monthlyIncomeInr, 75000)
    );
    const parsedWorkHours =
      body.monthlyWorkHours !== undefined && body.monthlyWorkHours !== null
        ? safeNumber(body.monthlyWorkHours, 176)
        : 176;
    const monthlyWorkHours = Math.min(
      400,
      Math.max(40, parsedWorkHours > 0 ? parsedWorkHours : 176)
    );
    const language = normalizeLanguage(body.language);
    const productsUsed: SarvamProductTag[] = [];

    // Regex fallbacks for resilience
    const otpFallback = extractOtpFallback(sms);
    const amountFallback = extractAmountFallback(sms);
    const refFallback = extractRefFallback(sms);
    const kindFallback = inferKindFallback(sms, otpFallback);
    const merchantFallback = inferMerchantFallback(sms, sender);

    // Step 1: Parse raw Indian SMS via Sarvam 105B Conversations (with regex fallback)
    let parsed: RawParsedSms = {};
    try {
      const llmResp = await chatComplete(
        [
          { role: "system", content: SMS_PARSER_SYSTEM_PROMPT },
          {
            role: "user",
            content: `Sender: ${sender}\nSMS: ${sms}`,
          },
        ],
        {
          model: "sarvam-105b-conversations",
          maxTokens: 320,
          temperature: 0.1,
        }
      );
      addProduct(productsUsed, "Sarvam 105B");
      parsed = extractJsonFromText<RawParsedSms>(llmResp.content);
    } catch {
      // Fall back cleanly to regex-extracted values
    }

    const kind = normalizeKind(parsed.kind, kindFallback);
    const paymentRail = normalizePaymentRail(
      parsed.paymentRail,
      inferRailFallback(sms, kind)
    );
    const merchant = safeString(parsed.merchant, merchantFallback);

    const parsedAmount = Math.round(safeNumber(parsed.amountInr, 0));
    // Guard against LLM accidentally returning the OTP code as the INR amount
    const otpNum = otpFallback ? Number(otpFallback) : -1;
    const amountInr =
      parsedAmount > 0 && parsedAmount !== otpNum
        ? parsedAmount
        : amountFallback;

    const category = safeString(
      parsed.category,
      kind === "autopay_leak"
        ? "Subscriptions"
        : kind === "otp_checkout"
          ? "Shopping"
          : kind === "failed_upi"
            ? "Failed UPI"
            : kind === "debit_leak"
              ? "Banking Fee"
              : "Everyday Spend"
    );

    const defaultSummary =
      kind === "otp_checkout"
        ? `OTP checkout for ₹${amountInr} at ${merchant}.`
        : kind === "autopay_leak"
          ? `Recurring UPI AutoPay debit of ₹${amountInr} to ${merchant}.`
          : kind === "failed_upi"
            ? `Failed UPI debit of ₹${amountInr} at ${merchant} pending reversal.`
            : kind === "debit_leak"
              ? `Flagged charge of ₹${amountInr} from ${merchant}.`
              : `Spent ₹${amountInr} at ${merchant} via ${paymentRail}.`;

    let summary = clampSummaryWords(
      redactOtpCodes(
        safeString(parsed.summary, defaultSummary),
        otpFallback,
        amountInr
      ),
      14
    );
    const indianRuleHint = safeString(
      parsed.indianRuleHint,
      defaultRuleHintForKind(kind)
    );
    const refId = safeString(parsed.refId, refFallback);

    // Step 2: Run Sarvam Prism (/v2/systemone) for calibrated risk scores
    let isLeakProb =
      kind === "autopay_leak"
        ? 0.88
        : kind === "debit_leak" || kind === "failed_upi"
          ? 0.82
          : 0.18;
    let isImpulseOtpRiskProb = kind === "otp_checkout" ? 0.78 : 0.15;
    let recoverableProb =
      kind === "autopay_leak" || kind === "failed_upi"
        ? 0.86
        : kind === "debit_leak"
          ? 0.74
          : 0.25;
    let prismLatencyMs = 0;

    try {
      const prismRes = await prismDecide(
        {
          rawSms: sms,
          sender,
          kind,
          merchant,
          amountInr,
          paymentRail,
          category,
          summary,
          monthlyIncomeInr,
        },
        {
          is_money_leak: {
            type: "noul",
            instructions:
              "Is this Indian bank/UPI SMS describing an avoidable money leak, unwanted UPI AutoPay recurring trap, hidden fee, overcharge, or failed UPI debit needing recovery?",
          },
          is_impulse_otp_risk: {
            type: "noul",
            instructions:
              "Is this SMS an online checkout OTP carrying high impulse-buy regret or FOMO risk for this Indian consumer?",
          },
          recoverable: {
            type: "noul",
            instructions:
              "Can the consumer realistically recover this money, revoke future AutoPay mandates, or claim an RBI/bank refund?",
          },
        }
      );
      addProduct(productsUsed, "Sarvam Prism");
      prismLatencyMs = prismRes.latencyMs;
      isLeakProb = extractNoul(prismRes.answers.is_money_leak, isLeakProb);
      isImpulseOtpRiskProb = extractNoul(
        prismRes.answers.is_impulse_otp_risk,
        isImpulseOtpRiskProb
      );
      recoverableProb = extractNoul(
        prismRes.answers.recoverable,
        recoverableProb
      );
    } catch {
      // Retain calibrated fallbacks if Prism is momentarily unreachable
    }

    const prismRiskProb =
      kind === "otp_checkout" ? isImpulseOtpRiskProb : isLeakProb;

    // Optional Mayura translation when non-English UI language is requested
    if (language !== "en-IN") {
      try {
        const translated = await translateMayura(
          summary,
          language,
          "en-IN",
          "modern-colloquial"
        );
        if (translated.translatedText) {
          summary = translated.translatedText;
          addProduct(productsUsed, "Mayura");
        }
      } catch {
        // Keep English summary on translation failure
      }
    }

    // Step 3: Build ActivityTransaction, optional MoneyLeak, and OTP workHoursCost
    const redactedSms = redactOtpCodes(sms, otpFallback, amountInr);
    summary = redactOtpCodes(summary, otpFallback, amountInr);

    const receivedAt = new Date().toISOString();
    const todayIso = receivedAt.slice(0, 10);

    const shouldCreateLeak =
      kind !== "otp_checkout" &&
      (kind === "autopay_leak" ||
        kind === "debit_leak" ||
        kind === "failed_upi" ||
        isLeakProb >= 0.65);

    let leak: MoneyLeak | null = null;
    if (shouldCreateLeak) {
      const leakCategory = mapLeakCategory(kind, paymentRail, sms, category);
      const isRecurringMonthly =
        kind === "autopay_leak" || leakCategory === "zombie_subscription";
      const annualizedDrainInr = isRecurringMonthly
        ? amountInr * 12
        : amountInr;
      const severity = computeSeverity(annualizedDrainInr, isLeakProb);

      const leakTitle =
        kind === "autopay_leak"
          ? `${merchant} UPI AutoPay Debit`
          : kind === "failed_upi"
            ? `Failed UPI Debit — ${merchant}`
            : `${merchant} Flagged Charge`;

      leak = {
        id: `leak_${crypto.randomUUID().slice(0, 8)}`,
        title: leakTitle,
        merchant,
        category: leakCategory,
        amountInr,
        isRecurringMonthly,
        annualizedDrainInr,
        detectedDate: todayIso,
        sourceDoc: `Live SMS (${sender})`,
        transactionRef: refId || undefined,
        summary,
        evidenceSnippet: redactedSms.slice(0, 220),
        indianRuleHint,
        prism: {
          isLeakProb,
          overchargeOrTrapProb: clamp01(
            kind === "autopay_leak" ? Math.max(isLeakProb, 0.8) : isLeakProb
          ),
          recoverabilityProb: recoverableProb,
          severityLabel: severity.label,
          severityScore: severity.score,
          latencyMs: prismLatencyMs,
        },
        status: "open",
      };
    }

    const transaction: ActivityTransaction = {
      id: `txn_${crypto.randomUUID().slice(0, 8)}`,
      merchant,
      amountInr,
      date: todayIso,
      paymentRail,
      category,
      isLeak: Boolean(leak),
      ...(leak ? { leakId: leak.id } : {}),
      source: `Live SMS (${sender})`,
      note: summary,
    };

    const workHoursCost =
      kind === "otp_checkout"
        ? calcWorkHours(amountInr, monthlyIncomeInr || 75000, monthlyWorkHours)
        : undefined;

    const event: IngestedSmsEvent = {
      id: `sms_${crypto.randomUUID().slice(0, 8)}`,
      kind,
      rawSms: redactedSms,
      sender,
      merchant,
      amountInr,
      paymentRail,
      summary,
      prismRiskProb,
      prismLatencyMs,
      ...(workHoursCost !== undefined ? { workHoursCost } : {}),
      leak,
      transaction,
      productsUsed,
      receivedAt,
    };

    pushSmsEvent(event);

    return NextResponse.json({ event }, { headers: guard.headers });
  } catch (err) {
    return safeErrorResponse(
      "ingest-sms",
      err,
      "Failed to ingest SMS event. Please try again.",
      guard.headers
    );
  }
}
