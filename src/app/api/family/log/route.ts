import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  chatComplete,
  dictateClean,
  extractJsonFromText,
  prismDecide,
  translateMayura,
  type PrismAnswer,
} from "@/lib/sarvam";
import {
  guardApiRequest,
  MAX_AUDIO_UPLOAD_BYTES,
  safeErrorResponse,
  validateAudioUpload,
} from "@/lib/security";
import {
  SUPPORTED_LANGUAGES,
  type FamilyEntry,
  type IndianLanguageCode,
  type SarvamProductTag,
} from "@/types/chupkese";

export const runtime = "nodejs";
export const maxDuration = 60;

const VALID_LANGUAGES = new Set<IndianLanguageCode>(
  SUPPORTED_LANGUAGES.map((l) => l.code)
);

function normalizeLanguage(
  value: unknown,
  fallback: IndianLanguageCode = "hi-IN"
): IndianLanguageCode {
  if (typeof value === "string") {
    const mapped = value === "or-IN" ? "od-IN" : value;
    if (VALID_LANGUAGES.has(mapped as IndianLanguageCode)) {
      return mapped as IndianLanguageCode;
    }
  }
  return fallback;
}

function safeString(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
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

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, Number(n.toFixed(4))));
}

function addProduct(list: SarvamProductTag[], tag: SarvamProductTag): void {
  if (!list.includes(tag)) list.push(tag);
}

function extractNoul(answer: PrismAnswer | undefined, fallback: number): number {
  if (answer && answer.type === "noul") return clamp01(answer.noul);
  return fallback;
}

interface RawFamilyExtraction {
  englishSummary?: unknown;
  amountInr?: unknown;
  category?: unknown;
  leakNote?: unknown;
}

export async function POST(request: NextRequest) {
  const guard = guardApiRequest(request, {
    bucket: "family_log",
    maxBodyBytes: MAX_AUDIO_UPLOAD_BYTES + 64 * 1024,
  });
  if (guard.response) return guard.response;

  try {
    const contentTypeHeader = request.headers.get("content-type") || "";
    let audioFile: File | null = null;
    let inputText = "";
    let memberName = "Family Member";
    let memberRole = "Household";
    let spokenLanguage: IndianLanguageCode = "hi-IN";
    let targetLanguage: IndianLanguageCode = "en-IN";
    let explicitSpokenLang = false;

    if (contentTypeHeader.includes("multipart/form-data")) {
      const formData = await request.formData();
      const audioEntry = formData.get("audio");
      if (audioEntry instanceof File && audioEntry.size > 0) {
        const audioErr = validateAudioUpload(audioEntry);
        if (audioErr) {
          return NextResponse.json(
            { error: audioErr },
            { status: 400, headers: guard.headers }
          );
        }
        audioFile = audioEntry;
      }
      inputText = safeString(formData.get("text")).slice(0, 1200);
      memberName = safeString(formData.get("memberName"), memberName).slice(0, 60);
      memberRole = safeString(formData.get("memberRole"), memberRole).slice(0, 60);
      const rawSpoken = formData.get("spokenLanguage");
      if (typeof rawSpoken === "string" && rawSpoken.trim()) {
        spokenLanguage = normalizeLanguage(rawSpoken, "hi-IN");
        explicitSpokenLang = true;
      }
      targetLanguage = normalizeLanguage(formData.get("targetLanguage"), "en-IN");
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
      inputText = safeString(body.text).slice(0, 1200);
      memberName = safeString(body.memberName, memberName).slice(0, 60);
      memberRole = safeString(body.memberRole, memberRole).slice(0, 60);
      if (typeof body.spokenLanguage === "string" && body.spokenLanguage.trim()) {
        spokenLanguage = normalizeLanguage(body.spokenLanguage, "hi-IN");
        explicitSpokenLang = true;
      }
      targetLanguage = normalizeLanguage(body.targetLanguage, "en-IN");
    }

    const productsUsed: SarvamProductTag[] = [];
    let rawTranscript = inputText;
    let cleanedDictation = inputText;

    if (audioFile) {
      const buffer = Buffer.from(await audioFile.arrayBuffer());
      const dictated = await dictateClean(
        buffer,
        audioFile.name || "family-voice.webm",
        audioFile.type || "audio/webm",
        explicitSpokenLang ? spokenLanguage : "auto"
      );
      addProduct(productsUsed, "Dictate");
      rawTranscript = dictated.text.trim() || inputText;
      cleanedDictation = dictated.text.trim() || inputText;
      if (!explicitSpokenLang && dictated.detectedLanguage) {
        spokenLanguage = normalizeLanguage(dictated.detectedLanguage, "hi-IN");
      }
    }

    if (!cleanedDictation.trim()) {
      return NextResponse.json(
        { error: "Please record a voice note or enter an expense text to log." },
        { status: 400 }
      );
    }

    // Parallel: extract structured expense + score suspicious/leak risk with Sarvam Prism
    const [extractResp, prismResp] = await Promise.all([
      chatComplete(
        [
          {
            role: "system",
            content: `You parse Indian family household voice notes (in Hindi, Tamil, Telugu, Marathi, Bengali, Kannada, Gujarati, Malayalam, Punjabi, Odia, or Hinglish) into a clean English expense record.
Return ONLY valid JSON:
{
  "englishSummary": "Crisp 1-sentence English summary of the spend or debit",
  "amountInr": 0,
  "category": "Groceries & Kirana" | "Pharmacy & Health" | "Utilities & Bills" | "AutoPay / Subscription" | "Dining & Delivery" | "Transport & FASTag" | "Household & Repairs" | "Shopping" | "Other",
  "leakNote": "Brief alert if there is an overcharge, unknown UPI debit, double deduction, or surprise fee; otherwise null"
}`,
          },
          {
            role: "user",
            content: `Speaker: ${memberName} (${memberRole})
Spoken language: ${spokenLanguage}
Note: "${cleanedDictation}"`,
          },
        ],
        { model: "sarvam-105b-conversations", maxTokens: 450, temperature: 0.15 }
      ),
      prismDecide(
        {
          memberName,
          memberRole,
          spokenLanguage,
          note: cleanedDictation,
        },
        {
          is_suspicious_or_overcharge: {
            type: "noul",
            instructions:
              "Does this family expense note describe an overcharge, unknown bank/UPI deduction, duplicate charge, hidden fee, or billing error?",
          },
          is_unusual_leak: {
            type: "noul",
            instructions:
              "Is this an avoidable recurring drain, unwanted AutoPay mandate, or unusual money leak that the family should investigate?",
          },
        }
      ).catch(() => null),
    ]);

    addProduct(productsUsed, "Sarvam 105B");
    if (prismResp) {
      addProduct(productsUsed, "Sarvam Prism");
    }

    let extracted: RawFamilyExtraction = {};
    try {
      extracted = extractJsonFromText<RawFamilyExtraction>(extractResp.content);
    } catch {
      extracted = {
        englishSummary: cleanedDictation,
        amountInr: 0,
        category: "Other",
        leakNote: null,
      };
    }

    const englishSummary = safeString(extracted.englishSummary, cleanedDictation);
    const amountInr = Math.round(safeNumber(extracted.amountInr, 0));
    const category = safeString(extracted.category, "Other");
    const leakNoteRaw = safeString(extracted.leakNote);
    const leakNote =
      leakNoteRaw && leakNoteRaw.toLowerCase() !== "null" ? leakNoteRaw : undefined;

    const suspiciousProb = prismResp
      ? extractNoul(prismResp.answers.is_suspicious_or_overcharge, 0.15)
      : leakNote
        ? 0.72
        : 0.15;
    const unusualProb = prismResp
      ? extractNoul(prismResp.answers.is_unusual_leak, 0.15)
      : leakNote
        ? 0.65
        : 0.12;

    const prismRiskProb = clamp01(Math.max(suspiciousProb, unusualProb));
    const flaggedAsLeak = prismRiskProb >= 0.55 || Boolean(leakNote);

    let translatedSummary = englishSummary;
    if (targetLanguage !== "en-IN") {
      try {
        const translated = await translateMayura(
          englishSummary,
          targetLanguage,
          "en-IN",
          "modern-colloquial"
        );
        if (translated.translatedText.trim()) {
          translatedSummary = translated.translatedText.trim();
          addProduct(productsUsed, "Mayura");
        }
      } catch {
        translatedSummary = englishSummary;
      }
    }

    const entry: FamilyEntry = {
      id: `fam_${crypto.randomUUID().slice(0, 8)}`,
      memberName,
      memberRole,
      spokenLanguage,
      rawTranscript,
      cleanedDictation,
      englishSummary,
      translatedSummary,
      amountInr,
      category,
      flaggedAsLeak,
      leakNote,
      prismRiskProb,
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json(
      { entry, productsUsed },
      { headers: guard.headers }
    );
  } catch (err) {
    return safeErrorResponse(
      "family-log",
      err,
      "Failed to log family voice expense. Please try again.",
      guard.headers
    );
  }
}
