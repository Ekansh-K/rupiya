import { NextRequest, NextResponse } from "next/server";
import { chatComplete, extractJsonFromText, translateMayura } from "@/lib/sarvam";
import { guardApiRequest, safeErrorResponse } from "@/lib/security";
import {
  SUPPORTED_LANGUAGES,
  type IndianLanguageCode,
  type MoneyLeak,
  type RecoveryKit,
  type SarvamProductTag,
} from "@/types/chupkese";

export const runtime = "nodejs";
export const maxDuration = 60;

const VALID_LANGUAGES = new Set<IndianLanguageCode>(
  SUPPORTED_LANGUAGES.map((l) => l.code)
);

function normalizeLanguage(value: unknown): IndianLanguageCode {
  if (typeof value === "string" && VALID_LANGUAGES.has(value as IndianLanguageCode)) {
    return value as IndianLanguageCode;
  }
  return "en-IN";
}

function safeString(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed || /^\.{2,}$/.test(trimmed)) return fallback;
  return trimmed;
}

interface RawRecoveryPayload {
  ruleCitation?: unknown;
  subject?: unknown;
  recipientHint?: unknown;
  disputeEmailBody?: unknown;
  rbiOrNchEscalation?: unknown;
  upiRevocationSteps?: unknown;
  negotiationScript?: {
    openingLine?: unknown;
    expectedPushback?: unknown;
    counterReply?: unknown;
    closingLine?: unknown;
  };
  audioScriptForRehearsal?: unknown;
}

const RECOVERY_SYSTEM_PROMPT = `You are Rupiya (रुपया)'s Indian Consumer Rights & RBI Dispute Recovery Specialist.
Given a detected Indian money leak, produce a legally accurate, immediately actionable Indian Recovery Kit as ONLY a single valid JSON object.

Cite the EXACT relevant Indian regulatory framework:
- UPI AutoPay / recurring debit traps / zombie subscriptions: RBI Framework for Processing of e-Mandates for Recurring Online Transactions (pre-debit notification 24h prior & one-tap revocation) & NPCI UPI AutoPay Mandate Revocation guidelines.
- Failed/unauthorized bank/card debits or credit card hidden fees: RBI Circular on Harmonisation of Turn Around Time (TAT) and Customer Compensation for Failed Transactions (₹100/day auto-compensation beyond T+1/T+5) & RBI Master Direction on Credit Card and Debit Card Issuance and Conduct, 2022.
- Quick-commerce / delivery / ticketing dark patterns: CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023 (drip pricing, basket sneaking, subscription traps) under Consumer Protection Act, 2019.
- Restaurant service charges: CCPA Guidelines prohibiting default/mandatory restaurant service charges (upheld by Hon'ble Delhi High Court) — service charge is strictly voluntary.
- Hospital / billing overcharges: Consumer Protection Act, 2019 (Unfair Trade Practice & Deficiency in Service) & IRDAI / Clinical Establishments itemized billing transparency norms.
- Unclaimed tax / reimbursement: Income Tax Act, 1961 Section 80C / Section 80D (including ₹5,000 preventive health checkup sub-limit) & Section 10 employer reimbursement rules.

Return strictly this JSON schema:
{
  "ruleCitation": "Exact Indian regulatory citation (1-2 crisp sentences)",
  "subject": "Formal email subject line referencing merchant, exact ₹ amount, and ref/date",
  "recipientHint": "Grievance / Nodal Officer email hint (e.g., grievance.officer@merchant.in or bank nodal desk)",
  "disputeEmailBody": "Complete, formal, ready-to-send email body using exact merchant, ₹ amount, date, transaction ref, and evidence. Use placeholders ONLY for [Your Full Name] and [Your Registered Mobile/Email].",
  "rbiOrNchEscalation": "Concrete escalation steps if unresolved: 30-day RBI Integrated Ombudsman Scheme (RB-IOS at cms.rbi.org.in) and/or National Consumer Helpline (1915 / consumerhelpline.gov.in / WhatsApp 8800001915).",
  "upiRevocationSteps": [
    "Step 1: Open Google Pay / PhonePe / Paytm...",
    "Step 2: ...",
    "Step 3: ...",
    "Step 4: ..."
  ],
  "negotiationScript": {
    "openingLine": "Firm, polite opening line for customer care call citing the exact charge and rule",
    "expectedPushback": "Typical script the customer care agent will use to deflect",
    "counterReply": "Sharp, calm counter-reply referencing RBI/CCPA rules and escalation ticket",
    "closingLine": "Clear closing demanding a written SR/complaint number and reversal timeline"
  },
  "audioScriptForRehearsal": "2-3 punchy spoken sentences (plain conversational prose, no markdown or bullets) that the user can rehearse aloud before calling customer care."
}`;

export async function POST(request: NextRequest) {
  const guard = guardApiRequest(request, {
    bucket: "recover",
    maxBodyBytes: 32 * 1024,
  });
  if (guard.response) return guard.response;

  try {
    let body: { leak?: MoneyLeak; language?: IndianLanguageCode };
    try {
      body = (await request.json()) as {
        leak?: MoneyLeak;
        language?: IndianLanguageCode;
      };
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400, headers: guard.headers }
      );
    }

    const leak = body.leak;
    if (
      !leak ||
      typeof leak !== "object" ||
      !safeString(leak.id) ||
      !safeString(leak.merchant)
    ) {
      return NextResponse.json(
        { error: "A valid MoneyLeak object (with id and merchant) is required." },
        { status: 400, headers: guard.headers }
      );
    }

    const language = normalizeLanguage(body.language);
    const productsUsed: SarvamProductTag[] = [];

    const userPrompt = `Generate an Indian Recovery Kit for this detected money leak:
- Leak ID: ${leak.id}
- Title: ${leak.title}
- Merchant: ${leak.merchant}
- Category: ${leak.category}
- Amount: ₹${leak.amountInr}${leak.isRecurringMonthly ? " / month (recurring)" : " (one-time)"}
- Annualized Drain: ₹${leak.annualizedDrainInr}
- Detected Date: ${leak.detectedDate}
- Transaction Ref: ${leak.transactionRef || "Not listed in snippet"}
- Source Document: ${leak.sourceDoc}
- Evidence Snippet: ${leak.evidenceSnippet}
- Summary: ${leak.summary}
- Rule Hint: ${leak.indianRuleHint}`;

    let parsed: RawRecoveryPayload;
    try {
      const llmResp = await chatComplete(
        [
          { role: "system", content: RECOVERY_SYSTEM_PROMPT },
          {
            role: "user",
            content: `${userPrompt}\n\nIMPORTANT: Return ONLY one complete, valid JSON object with real Indian regulatory details (never placeholders or "...").`,
          },
        ],
        { model: "sarvam-105b-conversations", maxTokens: 2200, temperature: 0.2 }
      );
      productsUsed.push("Sarvam 105B");
      parsed = extractJsonFromText<RawRecoveryPayload>(llmResp.content);
    } catch {
      const fallback = await chatComplete(
        [
          { role: "system", content: RECOVERY_SYSTEM_PROMPT },
          {
            role: "user",
            content: `${userPrompt}\n\nIMPORTANT: Output ONLY strict raw JSON with no markdown outside the JSON object.`,
          },
        ],
        { model: "sarvam-105b", maxTokens: 3200, temperature: 0.2 }
      );
      if (!productsUsed.includes("Sarvam 105B")) {
        productsUsed.push("Sarvam 105B");
      }
      parsed = extractJsonFromText<RawRecoveryPayload>(fallback.content);
    }

    const rawSteps = Array.isArray(parsed.upiRevocationSteps)
      ? parsed.upiRevocationSteps
          .map((s) => safeString(s))
          .filter((s) => s.length > 0)
      : [];

    const upiRevocationSteps =
      rawSteps.length >= 3
        ? rawSteps.slice(0, 6)
        : [
            "Open Google Pay, PhonePe, or Paytm and tap your Profile icon in the top corner.",
            "Navigate to Autopay / Manage AutoPay Mandates (under Payment Settings).",
            `Locate the active mandate for ${leak.merchant} and inspect its debit frequency and limit.`,
            "Tap Cancel / Revoke AutoPay Mandate and authenticate with your UPI PIN.",
            "Screenshot the revocation confirmation ID for any future RBI Ombudsman dispute.",
          ];

    let audioScriptForRehearsal = safeString(
      parsed.audioScriptForRehearsal,
      `Hello, I am calling regarding an unauthorized or unfair charge of rupees ${leak.amountInr} from ${leak.merchant} on ${leak.detectedDate}. Under RBI and CCPA consumer protection guidelines, please reverse this charge immediately and share my formal complaint ticket number.`
    )
      .replace(/[*#_`]/g, "")
      .trim();

    if (language !== "en-IN" && audioScriptForRehearsal) {
      try {
        const translated = await translateMayura(
          audioScriptForRehearsal,
          language,
          "en-IN",
          "modern-colloquial"
        );
        if (translated.translatedText.trim()) {
          audioScriptForRehearsal = translated.translatedText.trim();
          productsUsed.push("Mayura");
        }
      } catch {
        // Keep English rehearsal script if Mayura fails
      }
    }

    const neg = parsed.negotiationScript || {};
    const kit: RecoveryKit = {
      leakId: leak.id,
      ruleCitation: safeString(
        parsed.ruleCitation,
        leak.indianRuleHint ||
          "RBI Customer Protection & CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023."
      ),
      subject: safeString(
        parsed.subject,
        `Formal Dispute & Reversal Request: ₹${leak.amountInr} charge by ${leak.merchant} (${leak.detectedDate})`
      ),
      recipientHint: safeString(
        parsed.recipientHint,
        `Grievance Redressal / Nodal Officer — ${leak.merchant}`
      ),
      disputeEmailBody: safeString(
        parsed.disputeEmailBody,
        `Dear Grievance Redressal Officer,\n\nI am writing to formally dispute a charge of ₹${leak.amountInr} billed by ${leak.merchant} on ${leak.detectedDate}${leak.transactionRef ? ` (Ref: ${leak.transactionRef})` : ""}.\n\nEvidence: ${leak.evidenceSnippet}\n\nKindly reverse this charge within 7 working days and confirm cancellation of any recurring mandate. Failing resolution, I will escalate this matter via the National Consumer Helpline (1915) / RBI Integrated Ombudsman Scheme (RB-IOS).\n\nRegards,\n[Your Full Name]\n[Your Registered Mobile/Email]`
      ),
      rbiOrNchEscalation: safeString(
        parsed.rbiOrNchEscalation,
        "If unresolved within 30 days (or if the bank/merchant rejects without valid grounds), file a zero-fee escalation on RBI Integrated Ombudsman Scheme (cms.rbi.org.in) or call National Consumer Helpline 1915 / consumerhelpline.gov.in with your complaint ticket number."
      ),
      upiRevocationSteps,
      negotiationScript: {
        openingLine: safeString(
          neg.openingLine,
          `Hi, I noticed a charge of ₹${leak.amountInr} from ${leak.merchant} on ${leak.detectedDate}. I did not consent to this fee and would like an immediate reversal.`
        ),
        expectedPushback: safeString(
          neg.expectedPushback,
          "Sir/Ma'am, this is a system-generated charge as per our platform terms and cannot be reversed once billed."
        ),
        counterReply: safeString(
          neg.counterReply,
          "Platform terms cannot override RBI e-Mandate / CCPA Dark Patterns guidelines. Please escalate this to your supervisor or Grievance Officer and log a written service request."
        ),
        closingLine: safeString(
          neg.closingLine,
          "Please share the complaint reference number via SMS/email right now so I have a timestamped record for RBI/NCH escalation if needed."
        ),
      },
      audioScriptForRehearsal,
      productsUsed,
    };

    return NextResponse.json(kit, { headers: guard.headers });
  } catch (err) {
    return safeErrorResponse(
      "recover",
      err,
      "Failed to generate Recovery Kit. Please try again.",
      guard.headers
    );
  }
}
