import { NextRequest, NextResponse } from "next/server";
import { synthesizeBulbul } from "@/lib/sarvam";
import {
  SUPPORTED_LANGUAGES,
  type IndianLanguageCode,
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
  return "hi-IN";
}

interface TtsRequestBody {
  text?: string;
  languageCode?: IndianLanguageCode;
  speaker?: string;
  pace?: number;
}

export async function POST(request: NextRequest) {
  try {
    let body: TtsRequestBody;
    try {
      body = (await request.json()) as TtsRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      return NextResponse.json(
        { error: "Non-empty `text` is required for Bulbul v4 TTS." },
        { status: 400 }
      );
    }

    const languageCode = normalizeLanguage(body.languageCode);
    const langMeta =
      SUPPORTED_LANGUAGES.find((l) => l.code === languageCode) ??
      SUPPORTED_LANGUAGES[0];

    const speaker =
      typeof body.speaker === "string" && body.speaker.trim()
        ? body.speaker.trim()
        : langMeta.defaultSpeaker;

    const rawPace = typeof body.pace === "number" && Number.isFinite(body.pace)
      ? body.pace
      : 1.03;
    const pace = Math.max(0.5, Math.min(2.0, rawPace));

    const { audioDataUrl, latencyMs } = await synthesizeBulbul(
      text,
      languageCode,
      speaker,
      pace
    );

    return NextResponse.json({ audioDataUrl, latencyMs });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to synthesize speech.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
