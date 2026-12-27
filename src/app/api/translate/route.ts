import { NextRequest, NextResponse } from "next/server";
import { translateMayura } from "@/lib/sarvam";
import { guardApiRequest, safeErrorResponse } from "@/lib/security";
import {
  SUPPORTED_LANGUAGES,
  type IndianLanguageCode,
} from "@/types/chupkese";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BATCH_SIZE = 12;
const MAX_ITEM_CHARS = 600;
const MAX_TOTAL_CHARS = 4000;

const VALID_LANGUAGES = new Set<IndianLanguageCode>(
  SUPPORTED_LANGUAGES.map((l) => l.code)
);

function isValidLanguage(value: unknown): value is IndianLanguageCode {
  return (
    typeof value === "string" &&
    VALID_LANGUAGES.has(value as IndianLanguageCode)
  );
}

interface TranslateRequestBody {
  texts?: unknown;
  targetLanguage?: unknown;
  sourceLanguage?: unknown;
}

export async function POST(request: NextRequest) {
  const guard = guardApiRequest(request, {
    bucket: "translate",
    maxBodyBytes: 32 * 1024,
  });
  if (guard.response) return guard.response;

  try {
    let body: TranslateRequestBody;
    try {
      body = (await request.json()) as TranslateRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400, headers: guard.headers }
      );
    }

    if (!Array.isArray(body.texts) || body.texts.length === 0) {
      return NextResponse.json(
        { error: "`texts` must be a non-empty array of strings." },
        { status: 400, headers: guard.headers }
      );
    }

    if (body.texts.length > MAX_BATCH_SIZE) {
      return NextResponse.json(
        { error: `Maximum ${MAX_BATCH_SIZE} strings allowed per batch.` },
        { status: 400, headers: guard.headers }
      );
    }

    if (!isValidLanguage(body.targetLanguage)) {
      return NextResponse.json(
        { error: "A valid `targetLanguage` (IndianLanguageCode) is required." },
        { status: 400, headers: guard.headers }
      );
    }

    const targetLanguage: IndianLanguageCode = body.targetLanguage;
    const sourceLanguage: IndianLanguageCode | "auto" =
      body.sourceLanguage === "auto" || !body.sourceLanguage
        ? "auto"
        : isValidLanguage(body.sourceLanguage)
          ? body.sourceLanguage
          : "auto";

    const texts: string[] = body.texts.map((item) =>
      (typeof item === "string" ? item : String(item ?? "")).slice(
        0,
        MAX_ITEM_CHARS
      )
    );

    const totalChars = texts.reduce((sum, item) => sum + item.length, 0);
    if (totalChars > MAX_TOTAL_CHARS) {
      return NextResponse.json(
        { error: `Total translation payload exceeds ${MAX_TOTAL_CHARS} characters.` },
        { status: 400, headers: guard.headers }
      );
    }

    const t0 = Date.now();
    const translations = await Promise.all(
      texts.map(async (text) => {
        if (!text.trim()) return text;
        const res = await translateMayura(text, targetLanguage, sourceLanguage);
        return res.translatedText;
      })
    );
    const latencyMs = Date.now() - t0;

    return NextResponse.json(
      { translations, latencyMs },
      { headers: guard.headers }
    );
  } catch (err) {
    return safeErrorResponse(
      "translate",
      err,
      "Failed to translate texts. Please try again.",
      guard.headers
    );
  }
}
