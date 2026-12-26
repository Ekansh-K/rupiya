import { NextRequest, NextResponse } from "next/server";
import { translateMayura } from "@/lib/sarvam";
import {
  SUPPORTED_LANGUAGES,
  type IndianLanguageCode,
} from "@/types/chupkese";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BATCH_SIZE = 12;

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
  try {
    let body: TranslateRequestBody;
    try {
      body = (await request.json()) as TranslateRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.texts) || body.texts.length === 0) {
      return NextResponse.json(
        { error: "`texts` must be a non-empty array of strings." },
        { status: 400 }
      );
    }

    if (body.texts.length > MAX_BATCH_SIZE) {
      return NextResponse.json(
        { error: `Maximum ${MAX_BATCH_SIZE} strings allowed per batch.` },
        { status: 400 }
      );
    }

    if (!isValidLanguage(body.targetLanguage)) {
      return NextResponse.json(
        { error: "A valid `targetLanguage` (IndianLanguageCode) is required." },
        { status: 400 }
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
      typeof item === "string" ? item : String(item ?? "")
    );

    const t0 = Date.now();
    const translations = await Promise.all(
      texts.map(async (text) => {
        if (!text.trim()) return text;
        const res = await translateMayura(text, targetLanguage, sourceLanguage);
        return res.translatedText;
      })
    );
    const latencyMs = Date.now() - t0;

    return NextResponse.json({ translations, latencyMs });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to translate texts.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
