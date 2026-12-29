import { day, weekStart, total } from "@/lib/ledger";
import { NextRequest, NextResponse } from "next/server";
import { chatComplete, synthesizeBulbul, translateMayura } from "@/lib/sarvam";
import { formatINR } from "@/lib/finance";
import { guardApiRequest, safeErrorResponse } from "@/lib/security";
import {
  SUPPORTED_LANGUAGES,
  type FamilyEntry,
  type IndianLanguageCode,
  type SarvamProductTag,
} from "@/types/chupkese";

export const runtime = "nodejs";
export const maxDuration = 60;

const VALID_LANGUAGES = new Set<IndianLanguageCode>(
  SUPPORTED_LANGUAGES.map((l) => l.code),
);

function normalizeLanguage(value: unknown): IndianLanguageCode {
  if (
    typeof value === "string" &&
    VALID_LANGUAGES.has(value as IndianLanguageCode)
  ) {
    return value as IndianLanguageCode;
  }
  return "hi-IN";
}

function safeNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value))
    return Math.max(0, value);
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[^0-9.-]/g, ""));
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return fallback;
}

interface DigestRequestBody {
  language?: IndianLanguageCode;
  monthlyLeakInr?: number;
  moneyRescuedInr?: number;
  openLeaksCount?: number;
  recentFamilyEntries?: FamilyEntry[];
  upcomingWarranty?: string;
}

export async function POST(request: NextRequest) {
  const guard = guardApiRequest(request, {
    bucket: "family_digest",
    maxBodyBytes: 32 * 1024,
  });
  if (guard.response) return guard.response;

  try {
    let body: DigestRequestBody;
    try {
      body = (await request.json()) as DigestRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400, headers: guard.headers },
      );
    }

    const language = normalizeLanguage(body.language);
    const monthlyLeakInr = Math.round(safeNumber(body.monthlyLeakInr, 0));
    const moneyRescuedInr = Math.round(safeNumber(body.moneyRescuedInr, 0));
    const openLeaksCount = Math.round(safeNumber(body.openLeaksCount, 0));
    const today = day(),
      monday = weekStart(today);
    const recentFamilyEntries = Array.isArray(body.recentFamilyEntries)
      ? body.recentFamilyEntries.filter(
          (e) =>
            typeof e?.createdAt === "string" &&
            Number.isFinite(e.amountInr) &&
            day(e.createdAt) >= monday &&
            day(e.createdAt) <= today,
        )
      : [];
    const upcomingWarranty =
      typeof body.upcomingWarranty === "string" && body.upcomingWarranty.trim()
        ? body.upcomingWarranty.trim()
        : undefined;

    const productsUsed: SarvamProductTag[] = [];

    const familyHighlights = recentFamilyEntries
      .slice(0, 12)
      .map(
        (e) =>
          `${e.memberName} (${e.memberRole}): ${e.englishSummary} (${formatINR(e.amountInr)}${e.flaggedAsLeak ? ", FLAGGED LEAK" : ""})`,
      )
      .join("; ");

    const llmResp = await chatComplete(
      [
        {
          role: "system",
          content: `You are Rupiya (रुपया)'s warm Indian Family Finance Companion creating a crisp 45-second Sunday Family Audio Digest.
Rules:
- Write in clear, warm, natural spoken English (3 to 4 sentences total, ~65-95 words) suitable for reading aloud to parents and young adults together.
- Mention exact INR amounts rescued and remaining monthly leaks cleanly.
- Highlight any flagged family ledger alert or upcoming warranty deadline if provided.
- Plain spoken prose ONLY: NO markdown, NO bullet points, NO headings, NO emojis.`,
        },
        {
          role: "user",
          content: `Create this week's Sunday Family Audio Digest:
- Money rescued so far: ${formatINR(moneyRescuedInr)}
- Remaining monthly leaks: ${formatINR(monthlyLeakInr)}/month across ${openLeaksCount} open leaks
- Start with the exact spending total this week: ${formatINR(total(recentFamilyEntries))}.
- Examples from this week (do not sum these): ${familyHighlights || "No new entries logged yet this week."}
- Upcoming return/warranty reminder: ${upcomingWarranty || "None"}`,
        },
      ],
      { model: "sarvam-105b-conversations", maxTokens: 500, temperature: 0.55 },
    );
    productsUsed.push("Sarvam 105B");

    const scriptEnglish = llmResp.content
      .replace(/[*#_`~]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    let scriptNative = scriptEnglish;
    if (language !== "en-IN" && scriptEnglish) {
      try {
        const translated = await translateMayura(
          scriptEnglish,
          language,
          "en-IN",
          "modern-colloquial",
        );
        if (translated.translatedText.trim()) {
          scriptNative = translated.translatedText.trim();
          productsUsed.push("Mayura");
        }
      } catch {
        scriptNative = scriptEnglish;
      }
    }

    const langMeta =
      SUPPORTED_LANGUAGES.find((l) => l.code === language) ??
      SUPPORTED_LANGUAGES[0];

    let audioDataUrl: string | null = null;
    try {
      const tts = await synthesizeBulbul(
        scriptNative,
        language,
        langMeta.defaultSpeaker,
        1.0,
      );
      audioDataUrl = tts.audioDataUrl;
      productsUsed.push("Bulbul v4 Flash");
    } catch {
      audioDataUrl = null;
    }

    return NextResponse.json(
      {
        scriptNative,
        scriptEnglish,
        audioDataUrl,
        productsUsed,
      },
      { headers: guard.headers },
    );
  } catch (err) {
    return safeErrorResponse(
      "family-digest",
      err,
      "Failed to generate Sunday family audio digest. Please try again.",
      guard.headers,
    );
  }
}
