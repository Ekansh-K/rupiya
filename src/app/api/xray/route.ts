import { supportedAmount } from "@/lib/scan-evidence";
import { daysUntilReturn, printedReturnDate } from "@/lib/returns";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  chatComplete,
  extractJsonFromText,
  parseDocumentWithSarvam,
  prismDecide,
  translateMayura,
  type PrismAnswer,
} from "@/lib/sarvam";
import { lumpSumToSipValue, monthlyLeakToSipValue } from "@/lib/finance";
import {
  guardApiRequest,
  MAX_DOCUMENT_UPLOAD_BYTES,
  safeErrorResponse,
  validateDocumentUpload,
} from "@/lib/security";
import {
  SUPPORTED_LANGUAGES,
  type ActivityTransaction,
  type ConvenienceTaxBreakdown,
  type IndianLanguageCode,
  type LeakCategory,
  type MoneyLeak,
  type PrismLeakScores,
  type SarvamProductTag,
  type WarrantyItem,
  type XRayScanResult,
} from "@/types/chupkese";

export const runtime = "nodejs";
export const maxDuration = 60;

const VALID_DOC_TYPES: ReadonlyArray<XRayScanResult["docType"]> = [
  "bank_statement",
  "quick_commerce",
  "hospital_bill",
  "restaurant_bill",
  "sms_alerts",
  "handwritten_receipt",
];

const VALID_LEAK_CATEGORIES: ReadonlyArray<LeakCategory> = [
  "upi_autopay_trap",
  "zombie_subscription",
  "dark_pattern_fee",
  "credit_card_fee",
  "bill_overcharge",
  "illegal_service_charge",
  "missed_tax_reimbursement",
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

function normalizeLanguage(value: unknown): IndianLanguageCode {
  if (typeof value === "string" && VALID_LANGUAGES.has(value as IndianLanguageCode)) {
    return value as IndianLanguageCode;
  }
  return "en-IN";
}

function normalizeDocType(
  value: unknown,
  hint?: unknown
): XRayScanResult["docType"] {
  if (
    typeof value === "string" &&
    (VALID_DOC_TYPES as readonly string[]).includes(value)
  ) {
    return value as XRayScanResult["docType"];
  }
  if (
    typeof hint === "string" &&
    (VALID_DOC_TYPES as readonly string[]).includes(hint)
  ) {
    return hint as XRayScanResult["docType"];
  }
  return "bank_statement";
}

function normalizeCategory(value: unknown): LeakCategory {
  if (
    typeof value === "string" &&
    (VALID_LEAK_CATEGORIES as readonly string[]).includes(value)
  ) {
    return value as LeakCategory;
  }
  return "bill_overcharge";
}

function normalizePaymentRail(
  value: unknown,
  fallback: ActivityTransaction["paymentRail"] = "UPI"
): ActivityTransaction["paymentRail"] {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if ((VALID_PAYMENT_RAILS as readonly string[]).includes(trimmed)) {
      return trimmed as ActivityTransaction["paymentRail"];
    }
    const lower = trimmed.toLowerCase();
    if (lower.includes("autopay") || lower.includes("mandate")) {
      return "UPI AutoPay";
    }
    if (lower.includes("card")) return "Card";
    if (
      lower.includes("net") ||
      lower.includes("neft") ||
      lower.includes("imps") ||
      lower.includes("rtgs")
    ) {
      return "NetBanking";
    }
    if (lower.includes("cash")) return "Cash";
    if (lower.includes("upi")) return "UPI";
  }
  return fallback;
}

function findMatchingLeak(merchant: string, amount: number, leaks: MoneyLeak[]) {
  const key = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const target = key(merchant);
  const matches = leaks.filter(leak => target && key(leak.merchant) === target && leak.amountInr === amount);
  return matches.length === 1 ? matches[0] : undefined;
}

function safeNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, value);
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

function addProduct(list: SarvamProductTag[], tag: SarvamProductTag): void {
  if (!list.includes(tag)) list.push(tag);
}

function extractNoul(answer: PrismAnswer | undefined) {
  if (answer?.type === "noul" && answer.noul >= 0 && answer.noul <= 1) return answer.noul;
}

function extractSeverity(
  answer: PrismAnswer | undefined,
  amountInr: number,
  isRecurringMonthly: boolean
): { score: number; label: PrismLeakScores["severityLabel"] } {
  let score: number;
  if (answer && answer.type === "score" && Number.isFinite(answer.score)) {
    score = Math.max(0, Math.min(4, Math.round(answer.score)));
  } else {
    const annual = isRecurringMonthly ? amountInr * 12 : amountInr;
    score = annual >= 10000 ? 4 : annual >= 3500 ? 3 : annual >= 1000 ? 2 : 1;
  }

  let label: PrismLeakScores["severityLabel"] = "low";
  if (score >= 4) label = "critical";
  else if (score === 3) label = "high";
  else if (score === 2) label = "medium";
  return { score, label };
}

interface RawExtractedLeak {
  title?: unknown;
  merchant?: unknown;
  category?: unknown;
  amountInr?: unknown;
  isRecurringMonthly?: unknown;
  detectedDate?: unknown;
  transactionRef?: unknown;
  summary?: unknown;
  evidenceSnippet?: unknown;
  indianRuleHint?: unknown;
}

interface RawExtractedConvenienceTax {
  platform?: unknown;
  itemSubtotalInr?: unknown;
  hiddenFeesInr?: unknown;
  convenienceTaxPercent?: unknown;
  feeItems?: Array<{
    label?: unknown;
    amountInr?: unknown;
    isDarkPattern?: unknown;
  }>;
}

interface RawExtractedWarranty {
  productName?: unknown;
  merchant?: unknown;
  purchaseDate?: unknown;
  amountInr?: unknown;
  returnEvidence?: unknown;
  warrantyUntil?: unknown;
}

interface RawExtractedTransaction {
  merchant?: unknown;
  amountInr?: unknown;
  date?: unknown;
  paymentRail?: unknown;
  category?: unknown;
  isLeak?: unknown;
  note?: unknown;
}

interface RawXRayExtraction {
  docType?: unknown;
  leaks?: RawExtractedLeak[];
  transactions?: RawExtractedTransaction[];
  convenienceTax?: RawExtractedConvenienceTax | null;
  warranties?: RawExtractedWarranty[];
}

const XRAY_SYSTEM_PROMPT = `You are Rupiya (रुपया)'s Forensic Indian Money-Leak X-Ray Auditor.
Analyze the provided Indian financial document (bank statement, UPI/credit card SMS alerts, Swiggy/Zomato/Zepto/Blinkit/BookMyShow checkout, hospital/pharmacy bill, restaurant bill, or handwritten receipt) and return ONLY a single valid JSON object.

Detect EVERY genuine Indian consumer money leak, including:
1. "upi_autopay_trap": ₹1/₹2/₹5 UPI AutoPay trial mandates converting into ₹199–₹999/month recurring debits.
2. "zombie_subscription": Unused or forgotten OTT, SaaS, cloud, gym, gaming, or app subscriptions billing monthly/annually.
3. "dark_pattern_fee": Quick-commerce/delivery/ticketing dark patterns — handling fees, surge/rain fees, small cart fees, platform fees, inflated packaging charges, pre-checked charity donations, forced tips, or auto-added passes.
4. "credit_card_fee": Hidden Dynamic Currency Conversion (DCC) markups, unexpected annual/renewal fees, utility/rent/wallet surcharge, finance charges, or forex markups.
5. "bill_overcharge": Hospital/clinic unbundled consumables (gloves, syringes, PPE, drapes), duplicate line items, inflated MRP/pharmacy billing, or utility overbilling.
6. "illegal_service_charge": A separately itemized service charge to check. Do not claim a legal violation.
7. "missed_tax_reimbursement": Unclaimed Section 80C/80D preventive health checkups, medical insurance, or employer-reimbursable bills (broadband, books, fuel, LTA).

Return strictly this JSON schema (no markdown commentary outside JSON):
{
  "docType": "bank_statement" | "quick_commerce" | "hospital_bill" | "restaurant_bill" | "sms_alerts" | "handwritten_receipt",
  "leaks": [
    {
      "title": "Short crisp title (max 60 chars)",
      "merchant": "Merchant or bank name",
      "category": "upi_autopay_trap" | "zombie_subscription" | "dark_pattern_fee" | "credit_card_fee" | "bill_overcharge" | "illegal_service_charge" | "missed_tax_reimbursement",
      "amountInr": 499,
      "isRecurringMonthly": true,
      "detectedDate": "YYYY-MM-DD",
      "transactionRef": "UTR / Mandate ID / Bill No if present, else empty string",
      "summary": "1-2 clear sentences explaining the leak and why the user is losing money.",
      "evidenceSnippet": "Exact short verbatim snippet from the document proving this leak",
      "indianRuleHint": "Policy to check, if applicable"
    }
  ],
  "convenienceTax": {
    "platform": "Zepto / Blinkit / Swiggy / Zomato / BookMyShow",
    "itemSubtotalInr": 320,
    "hiddenFeesInr": 96,
    "convenienceTaxPercent": 30.0,
    "feeItems": [
      { "label": "Handling & Packaging Fee", "amountInr": 35, "isDarkPattern": true }
    ]
  } | null,
  "warranties": [
    {
      "productName": "Electronics or appliance product name",
      "merchant": "Seller / Store",
      "purchaseDate": "YYYY-MM-DD",
      "amountInr": 14999,
      "returnEvidence": "Exact printed line containing the return deadline",
      "warrantyUntil": "YYYY-MM-DD or empty"
    }
  ],
  "transactions": [
    {
      "merchant": "Merchant or payee name",
      "amountInr": 499,
      "date": "YYYY-MM-DD",
      "paymentRail": "UPI" | "UPI AutoPay" | "Card" | "NetBanking" | "Cash",
      "category": "Groceries / Transport / Utilities / Subscriptions / Dining / Shopping / Healthcare / Banking Fee",
      "isLeak": false,
      "note": "Brief 3-8 word summary of the charge"
    }
  ]
}

Rules:
- Populate "convenienceTax" ONLY if the document is a quick-commerce, food delivery, or ticketing checkout with fees; otherwise set "convenienceTax" to null.
- Include a return only if a specific return deadline is printed. Never infer a return period from a product, seller or warranty.
- Quote evidenceSnippet verbatim. Only flag the disputed difference, never the full receipt total without evidence. Do not infer a violation from a service charge alone. A retail bag or backpack is merchandise. A discount is a saving. Never flag the list price or discount as a charge. Omit speculative findings. Explain the calculation in summary.
- For a single receipt record one payment for the final amount paid. Do not add line items, discounts, taxes or findings as separate payments. Exclude incoming credits, refunds, failed payments and pending authorizations.
- Populate "transactions" with up to 12 transactions found in the statement/bill/SMS, including BOTH routine non-leak spends (e.g., Metro, Groceries, Utilities, Pharmacy) AND leaked charges. Set "isLeak": true only when the transaction matches a leak.
- All numeric amounts must be plain INR numbers (no ₹ symbols or commas).
- Include up to 6 highest-impact leaks sorted by financial impact.`;

export async function POST(request: NextRequest) {
  const guard = guardApiRequest(request, {
    bucket: "xray",
    maxBodyBytes: MAX_DOCUMENT_UPLOAD_BYTES + 128 * 1024,
  });
  if (guard.response) return guard.response;

  try {
    const contentTypeHeader = request.headers.get("content-type") || "";
    let uploadedFile: File | null = null;
    let rawText = "";
    let sourceLabel = "";
    let language: IndianLanguageCode = "en-IN";
    let docTypeHint: string | undefined;

    if (contentTypeHeader.includes("multipart/form-data")) {
      const formData = await request.formData();
      const fileEntry = formData.get("file");
      if (fileEntry instanceof File && fileEntry.size > 0) {
        const docErr = validateDocumentUpload(fileEntry);
        if (docErr) {
          return NextResponse.json(
            { error: docErr },
            { status: 400, headers: guard.headers }
          );
        }
        uploadedFile = fileEntry;
      }
      rawText = safeString(formData.get("rawText")).slice(0, 25000);
      sourceLabel = safeString(formData.get("sourceLabel")).slice(0, 140);
      language = normalizeLanguage(formData.get("language"));
      const hintVal = formData.get("docTypeHint");
      docTypeHint =
        typeof hintVal === "string" && hintVal.trim()
          ? hintVal.trim().slice(0, 48)
          : undefined;
    } else {
      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return NextResponse.json(
          { error: "Invalid JSON request body." },
          { status: 400, headers: guard.headers }
        );
      }
      rawText = safeString(body.rawText).slice(0, 25000);
      sourceLabel = safeString(body.sourceLabel).slice(0, 140);
      language = normalizeLanguage(body.language);
      docTypeHint = safeString(body.docTypeHint).slice(0, 48) || undefined;
    }

    if (!uploadedFile && !rawText) {
      return NextResponse.json(
        { error: "Please upload a bill/statement file or paste document text to scan." },
        { status: 400, headers: guard.headers }
      );
    }

    const productsUsed: SarvamProductTag[] = [];
    let extractedDocText = rawText;

    if (uploadedFile) {
      const arrayBuf = await uploadedFile.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const fileName = uploadedFile.name || "uploaded-document";
      const fileType = uploadedFile.type || "application/octet-stream";

      if (!sourceLabel) {
        sourceLabel = fileName;
      }

      const isPlainTextFile =
        fileType.startsWith("text/") || /\.(txt|csv|md)$/i.test(fileName);

      if (isPlainTextFile) {
        const fileText = buffer.toString("utf8").trim();
        extractedDocText = extractedDocText
          ? `${fileText}\n\n${extractedDocText}`
          : fileText;
      } else {
        const docContentMode =
          docTypeHint === "handwritten_receipt" ? "handwritten" : "mixed";
        const parsed = await parseDocumentWithSarvam(
          buffer,
          fileName,
          fileType,
          language,
          docContentMode
        );
        addProduct(productsUsed, parsed.engine);
        extractedDocText = extractedDocText
          ? `${parsed.text}\n\n${extractedDocText}`
          : parsed.text;
      }
    }

    if (!extractedDocText.trim()) {
      return NextResponse.json(
        { error: "No readable text could be extracted from the document." },
        { status: 422 }
      );
    }

    if (!sourceLabel) {
      sourceLabel = "Pasted Financial Document";
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const userPrompt = `Today's date: ${todayIso}
Source label: ${sourceLabel}
Document type hint: ${docTypeHint || "auto-detect"}

DOCUMENT CONTENT:
${extractedDocText.slice(0, 14000)}`;

    let extraction: RawXRayExtraction;
    const llmResp = await chatComplete(
      [
        { role: "system", content: XRAY_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      { model: "sarvam-105b", maxTokens: 3600, temperature: 0.2 }
    );
    addProduct(productsUsed, "Sarvam 105B");

    try {
      extraction = extractJsonFromText<RawXRayExtraction>(llmResp.content);
    } catch {
      const fallbackResp = await chatComplete(
        [
          { role: "system", content: XRAY_SYSTEM_PROMPT },
          {
            role: "user",
            content: `${userPrompt}\n\nIMPORTANT: Return ONLY raw valid JSON with no markdown text before or after.`,
          },
        ],
        { model: "sarvam-105b-conversations", maxTokens: 2400, temperature: 0.1 }
      );
      extraction = extractJsonFromText<RawXRayExtraction>(fallbackResp.content);
    }

    const docType = normalizeDocType(extraction.docType, docTypeHint);
    const rawLeaks = Array.isArray(extraction.leaks) ? extraction.leaks.filter(item =>
      item && VALID_LEAK_CATEGORIES.includes(item.category as LeakCategory) &&
      supportedAmount(safeString(item.category), safeString(item.title), safeString(item.summary),
        safeString(item.evidenceSnippet), Math.round(safeNumber(item.amountInr))) &&
      safeString(item.evidenceSnippet) &&
      extractedDocText.replace(/\s+/g, " ").includes(safeString(item.evidenceSnippet).trim().replace(/\s+/g, " "))
    ).slice(0, 6) : [];

    // Score each detected leak in parallel with Sarvam Prism (/v2/systemone)
    const prismLatencies: number[] = [];
    const scoredLeaks: MoneyLeak[] = await Promise.all(
      rawLeaks.map(async (item, idx): Promise<MoneyLeak> => {
        const amountInr = Math.round(safeNumber(item.amountInr, 0));
        const isRecurringMonthly = item.isRecurringMonthly === true;
        const category = normalizeCategory(item.category);
        const title = safeString(item.title, `Detected Leak #${idx + 1}`);
        const merchant = safeString(item.merchant, "Unknown Merchant");
        const summary = safeString(
          item.summary,
          `Potential money leak of ₹${amountInr} at ${merchant}.`
        );
        const evidenceSnippet = safeString(item.evidenceSnippet, `${merchant} - ₹${amountInr}`);
        const indianRuleHint = safeString(
          item.indianRuleHint,
          "Check the merchant’s terms"
        );
        const detectedDate = safeString(item.detectedDate, todayIso);
        const transactionRef = safeString(item.transactionRef) || undefined;

        let prismScores: PrismLeakScores;
        try {
          const prismRes = await prismDecide(
            {
              docType,
              title,
              merchant,
              category,
              amountInr,
              isRecurringMonthly,
              evidenceSnippet,
              summary,
              indianRuleHint,
            },
            {
              is_leak: {
                type: "noul",
                instructions:
                  "Is this line item genuinely an avoidable money leak, unwanted recurring debit, hidden fee, overcharge, or missed tax/reimbursement benefit for an Indian consumer?",
              },
              overcharge_or_trap: {
                type: "noul",
                instructions:
                  "Does this involve a dark pattern, deceptive trial-to-autopay trap, hidden surcharge, illegal service charge, or unfair billing overcharge?",
              },
              recoverable: {
                type: "noul",
                instructions:
                  "Can an Indian consumer realistically recover this money, dispute/reverse the fee, revoke future debits, or claim tax/reimbursement?",
              },
              severity: {
                type: "score",
                instructions:
                  "Score the urgency and financial severity of this money leak for an Indian household.",
                criteria: ["none", "low", "medium", "high", "critical"],
              },
            }
          );

          addProduct(productsUsed, "Sarvam Prism");
          prismLatencies.push(prismRes.latencyMs);

          const sev = extractSeverity(
            prismRes.answers.severity,
            amountInr,
            isRecurringMonthly
          );

          prismScores = {
            isLeakProb: extractNoul(prismRes.answers.is_leak),
            overchargeOrTrapProb: extractNoul(prismRes.answers.overcharge_or_trap),
            recoverabilityProb: extractNoul(prismRes.answers.recoverable),
            severityLabel: sev.label,
            severityScore: sev.score,
            latencyMs: prismRes.latencyMs,
          };
        } catch {
          const fallbackSev = extractSeverity(undefined, amountInr, isRecurringMonthly);
          prismScores = {
            severityLabel: fallbackSev.label,
            severityScore: fallbackSev.score,
          };
        }

        return {
          id: `leak_${crypto.randomUUID().slice(0, 8)}`,
          title,
          merchant,
          category,
          amountInr,
          isRecurringMonthly,
          annualizedDrainInr: isRecurringMonthly ? amountInr * 12 : amountInr,
          detectedDate,
          sourceDoc: sourceLabel,
          transactionRef,
          summary,
          evidenceSnippet,
          evidenceMatched: true,
          indianRuleHint,
          prism: prismScores,
          status: "open",
        };
      })
    );

    // Translate leak titles and summaries into requested Indian language via Mayura
    let finalLeaks = scoredLeaks;
    if (language !== "en-IN" && scoredLeaks.length > 0) {
      let translatedAny = false;
      finalLeaks = await Promise.all(
        scoredLeaks.map(async (leak) => {
          try {
            const [tTitle, tSummary] = await Promise.all([
              translateMayura(leak.title, language, "en-IN", "modern-colloquial"),
              translateMayura(leak.summary, language, "en-IN", "modern-colloquial"),
            ]);
            translatedAny = true;
            return {
              ...leak,
              title: tTitle.translatedText || leak.title,
              summary: tSummary.translatedText || leak.summary,
            };
          } catch {
            return leak;
          }
        })
      );
      if (translatedAny) {
        addProduct(productsUsed, "Mayura");
      }
    }

    // Normalize convenienceTax breakdown if present
    let convenienceTax: ConvenienceTaxBreakdown | null = null;
    if (extraction.convenienceTax && typeof extraction.convenienceTax === "object") {
      const rawCt = extraction.convenienceTax;
      const feeItems = Array.isArray(rawCt.feeItems)
        ? rawCt.feeItems
            .map((fi) => ({
              label: safeString(fi.label, "Extra Fee"),
              amountInr: Math.round(safeNumber(fi.amountInr, 0)),
              isDarkPattern: Boolean(fi.isDarkPattern),
            }))
            .filter((fi) => fi.amountInr > 0)
        : [];
      const itemSubtotalInr = Math.round(safeNumber(rawCt.itemSubtotalInr, 0));
      const summedFees = feeItems.reduce((acc, f) => acc + f.amountInr, 0);
      const hiddenFeesInr = Math.round(
        summedFees > 0 ? summedFees : safeNumber(rawCt.hiddenFeesInr, 0)
      );
      if (itemSubtotalInr > 0 || hiddenFeesInr > 0 || feeItems.length > 0) {
        const computedPct =
          itemSubtotalInr > 0 && hiddenFeesInr > 0
            ? Number(((hiddenFeesInr / itemSubtotalInr) * 100).toFixed(1))
            : 0;
        convenienceTax = {
          platform: safeString(rawCt.platform, sourceLabel),
          itemSubtotalInr,
          hiddenFeesInr,
          convenienceTaxPercent: computedPct,
          feeItems,
        };
      }
    }

    // Normalize warranty items
    const warranties: WarrantyItem[] = Array.isArray(extraction.warranties)
      ? extraction.warranties
          .filter((w) => safeString(w.productName).length > 0)
          .flatMap((w) => {
            const returnEvidence = safeString(w.returnEvidence);
            const returnDeadline = printedReturnDate(returnEvidence, extractedDocText);
            if (!returnDeadline) return [];
            return [{
              id: `war_${crypto.randomUUID().slice(0, 8)}`,
              productName: safeString(w.productName, "Purchased Item"),
              merchant: safeString(w.merchant, sourceLabel),
              purchaseDate: safeString(w.purchaseDate),
              amountInr: Math.round(safeNumber(w.amountInr, 0)),
              returnDeadline, returnEvidence,
              warrantyUntil: safeString(w.warrantyUntil),
              daysLeftReturn: daysUntilReturn(returnDeadline) ?? 0,
              sourceDoc: sourceLabel,
            }];
          })
      : [];

    const totalMonthlyLeakInr = finalLeaks
      .filter((l) => l.isRecurringMonthly)
      .reduce((sum, l) => sum + l.amountInr, 0);
    const totalOneTimeRecoverableInr = finalLeaks
      .filter((l) => !l.isRecurringMonthly)
      .reduce((sum, l) => sum + l.amountInr, 0);
    const tenYearSipLostInr =
      monthlyLeakToSipValue(totalMonthlyLeakInr) +
      lumpSumToSipValue(totalOneTimeRecoverableInr);

    const prismLatencyMs =
      prismLatencies.length > 0
        ? Math.round(
            prismLatencies.reduce((a, b) => a + b, 0) / prismLatencies.length
          )
        : 0;

    // Normalize extracted transactions (linking leakId when matching a detected leak)
    const rawTransactions = Array.isArray(extraction.transactions)
      ? extraction.transactions.slice(0, 12)
      : [];

    const parsedTransactions: ActivityTransaction[] = rawTransactions
      .map((item): ActivityTransaction | null => {
        const merchant = safeString(item.merchant);
        const amountInr = Math.round(safeNumber(item.amountInr, 0));
        if (!merchant || amountInr <= 0) return null;

        const matchedLeak = findMatchingLeak(
          merchant,
          amountInr,
          scoredLeaks
        );
        const defaultRail: ActivityTransaction["paymentRail"] =
          matchedLeak?.category === "upi_autopay_trap"
            ? "UPI AutoPay"
            : matchedLeak?.category === "credit_card_fee"
              ? "Card"
              : "UPI";

        return {
          id: `txn_${crypto.randomUUID().slice(0, 8)}`,
          merchant,
          amountInr,
          date: safeString(item.date, todayIso),
          paymentRail: normalizePaymentRail(item.paymentRail, defaultRail),
          category: safeString(
            item.category,
            matchedLeak ? matchedLeak.category.replace(/_/g, " ") : "General"
          ),
          isLeak: Boolean(matchedLeak),
          ...(matchedLeak ? { leakId: matchedLeak.id } : {}),
          source: sourceLabel,
          note: safeString(item.note, matchedLeak?.title) || undefined,
        };
      })
      .filter((t): t is ActivityTransaction => t !== null);

    const transactions: ActivityTransaction[] =
      parsedTransactions.length > 0
        ? parsedTransactions
        : finalLeaks.map((l) => ({
            id: `txn_${l.id}`,
            merchant: l.merchant,
            amountInr: l.amountInr,
            date: l.detectedDate,
            paymentRail:
              l.category === "upi_autopay_trap"
                ? "UPI AutoPay"
                : l.category === "credit_card_fee"
                  ? "Card"
                  : "UPI",
            category: l.category.replace(/_/g, " "),
            isLeak: true,
            leakId: l.id,
            source: sourceLabel,
            note: l.title,
          }));

    const result: XRayScanResult = {
      scanId: `scan_${crypto.randomUUID().slice(0, 8)}`,
      sourceLabel,
      docType,
      rawExtractedPreview: extractedDocText.trim().slice(0, 600),
      leaks: finalLeaks,
      transactions,
      convenienceTax,
      warranties,
      totalMonthlyLeakInr,
      totalOneTimeRecoverableInr,
      tenYearSipLostInr,
      productsUsed,
      prismLatencyMs,
      scannedAt: new Date().toISOString(),
    };

    return NextResponse.json(result, { headers: guard.headers });
  } catch (err) {
    return safeErrorResponse(
      "xray",
      err,
      "Failed to complete Money Leak X-Ray scan. Please try again.",
      guard.headers
    );
  }
}
