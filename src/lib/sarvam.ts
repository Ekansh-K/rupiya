import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SarvamAIClient } from "sarvamai";
import type { IndianLanguageCode } from "@/types/chupkese";

const SARVAM_BASE = "https://api.sarvam.ai";

interface SarvamAuthHeaders {
  headers: Record<string, string>;
  mode: "api-key" | "cli-bearer";
}

/**
 * Resolves Sarvam authentication:
 * 1. Production / Vercel: process.env.SARVAM_API_KEY via `api-subscription-key`
 * 2. Local Dev seamlessly: `~/.config/sarvam/credentials.json` via `Authorization: Bearer <token>`
 */
export function getSarvamAuth(): SarvamAuthHeaders {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (apiKey) {
    return {
      headers: { "api-subscription-key": apiKey },
      mode: "api-key",
    };
  }

  try {
    const credPath = path.join(os.homedir(), ".config", "sarvam", "credentials.json");
    if (fs.existsSync(credPath)) {
      const parsed = JSON.parse(fs.readFileSync(credPath, "utf8"));
      const profileName = process.env.SARVAM_PROFILE || "default";
      const profile = parsed?.profiles?.[profileName];
      if (profile?.token) {
        return {
          headers: { Authorization: `Bearer ${profile.token}` },
          mode: "cli-bearer",
        };
      }
      if (profile?.apiKey) {
        return {
          headers: { "api-subscription-key": profile.apiKey },
          mode: "api-key",
        };
      }
    }
  } catch {
    // Fall through to explicit error
  }

  throw new Error(
    "Missing Sarvam credentials. Set SARVAM_API_KEY in .env.local or sign in with `sarvam login`."
  );
}

/**
 * Official SarvamAIClient SDK instance (used when SARVAM_API_KEY is configured).
 */
export function getSarvamSdkClient(): SarvamAIClient | null {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) return null;
  return new SarvamAIClient({ apiSubscriptionKey: apiKey });
}

// ---------- 1. SARVAM PRISM (/v2/systemone) ----------

export type PrismQuestion =
  | { type: "noul"; instructions: string }
  | { type: "choice"; instructions: string; criteria: Record<string, string> }
  | { type: "score"; instructions: string; criteria: string[] };

export interface PrismAnswerNoul {
  type: "noul";
  noul: number;
}

export interface PrismAnswerChoice {
  type: "choice";
  choice: string;
  confidence: number;
  probabilities: Record<string, number>;
}

export interface PrismAnswerScore {
  type: "score";
  score: number;
  confidence: number;
  legend: Record<string, string>;
  probabilities: Record<string, number>;
}

export type PrismAnswer = PrismAnswerNoul | PrismAnswerChoice | PrismAnswerScore;

export interface PrismResponse {
  model: string;
  answers: Record<string, PrismAnswer>;
  latencyMs: number;
}

export async function prismDecide(
  state: string | Record<string, unknown>,
  questions: Record<string, PrismQuestion>
): Promise<PrismResponse> {
  const { headers } = getSarvamAuth();
  const t0 = Date.now();

  const res = await fetch(`${SARVAM_BASE}/v2/systemone`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify({
      model: "sarvam-prism",
      state,
      questions,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Sarvam Prism failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  return {
    model: data.model || "sarvam-prism",
    answers: data.answers || {},
    latencyMs: Date.now() - t0,
  };
}

// ---------- 2. SARVAM 105B & TOKEN FACTORY (/v2/chat/completions) ----------

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
}

export async function chatComplete(
  messages: ChatMessage[],
  opts?: {
    model?: "sarvam-105b" | "sarvam-105b-conversations" | "gemma4" | "glm5.3-flash";
    maxTokens?: number;
    temperature?: number;
  }
): Promise<{ content: string; model: string; latencyMs: number }> {
  const { headers } = getSarvamAuth();
  const model = opts?.model ?? "sarvam-105b-conversations";
  // Note: sarvam-105b emits reasoning_content before content, so ensure generous token budget
  const maxTokens = opts?.maxTokens ?? (model === "sarvam-105b" ? 2800 : 1200);
  const t0 = Date.now();

  const res = await fetch(`${SARVAM_BASE}/v2/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      temperature: opts?.temperature ?? 0.3,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Sarvam Chat (${model}) failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const msg = data?.choices?.[0]?.message;
  const content: string = (msg?.content ?? msg?.reasoning_content ?? "").trim();

  return {
    content,
    model,
    latencyMs: Date.now() - t0,
  };
}

/**
 * Extracts valid JSON from an LLM response (handles markdown code fences cleanly).
 */
export function extractJsonFromText<T>(raw: string): T {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
  }
  return JSON.parse(candidate) as T;
}

// ---------- 3. DOCUMENT AI (Sarvam Vision v1) + TOKEN FACTORY VISION FALLBACK ----------

export async function parseDocumentWithSarvam(
  fileBuffer: Buffer,
  filename: string,
  mimeType: string,
  language: IndianLanguageCode = "en-IN",
  contentType: "printed" | "handwritten" | "mixed" = "mixed"
): Promise<{ text: string; engine: "Document AI" | "Token Factory"; latencyMs: number }> {
  const { headers } = getSarvamAuth();
  const t0 = Date.now();

  const isImage = mimeType.startsWith("image/");

  // Try official Document AI async job first
  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(fileBuffer)], { type: mimeType || "application/octet-stream" });
    form.append("file", blob, filename);
    form.append("language", language);
    form.append("output_format", "md");
    form.append("content_type", contentType);
    form.append("model", "sarvam-vision-v1");

    const submitRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/parse`, {
      method: "POST",
      headers,
      body: form,
    });

    if (submitRes.ok) {
      const submitData = await submitRes.json();
      const jobId = submitData?.job_id;
      if (jobId) {
        // Poll up to ~18 seconds for snappy UX
        for (let attempt = 0; attempt < 9; attempt++) {
          await new Promise((r) => setTimeout(r, 2000));
          const statusRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/${jobId}/status`, { headers });
          if (!statusRes.ok) break;
          const statusJson = await statusRes.json();
          const st = String(statusJson?.status || "").toLowerCase();
          if (st === "completed" || st === "partially_completed") {
            const resultsRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/${jobId}/results`, { headers });
            if (resultsRes.ok) {
              const resultsJson = await resultsRes.json();
              const extractedText = flattenDocAiResults(resultsJson);
              if (extractedText.length > 15) {
                return { text: extractedText, engine: "Document AI", latencyMs: Date.now() - t0 };
              }
            }
            break;
          }
          if (st === "failed" || st === "rejected") break;
        }
      }
    }
  } catch {
    // Fall through to Token Factory multimodal vision for images
  }

  // Fast multimodal vision fallback on Sarvam Token Factory (`gemma4`) for bill/checkout images
  if (isImage) {
    const base64 = fileBuffer.toString("base64");
    const dataUri = `data:${mimeType};base64,${base64}`;
    const visionResp = await chatComplete(
      [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Extract ALL visible text, merchant name, date, every line item, taxes, convenience/handling/delivery/packaging/surge fees, tips, donations, and total amount from this Indian bill/receipt/checkout screenshot. Preserve exact ₹ numbers and handwritten regional items verbatim.",
            },
            { type: "image_url", image_url: { url: dataUri } },
          ],
        },
      ],
      { model: "gemma4", maxTokens: 1600, temperature: 0.1 }
    );
    return {
      text: visionResp.content,
      engine: "Token Factory",
      latencyMs: Date.now() - t0,
    };
  }

  throw new Error("Could not extract text from uploaded file. Please try a clearer image, PDF, or paste the text/SMS.");
}

function flattenDocAiResults(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw;
  const lines: string[] = [];
  const walk = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node === "object") {
      const rec = node as Record<string, unknown>;
      if (typeof rec.text === "string" && rec.text.trim()) {
        lines.push(rec.text.trim());
      } else if (typeof rec.markdown === "string" && rec.markdown.trim()) {
        lines.push(rec.markdown.trim());
      } else if (typeof rec.content === "string" && rec.content.trim()) {
        lines.push(rec.content.trim());
      } else {
        Object.values(rec).forEach(walk);
      }
    }
  };
  walk(raw);
  return lines.join("\n").trim();
}

// ---------- 4. SAARAS v4 SPEECH-TO-TEXT (/speech-to-text) ----------

export async function transcribeSaaras(
  audioBuffer: Buffer,
  filename: string,
  mimeType: string,
  languageCode: IndianLanguageCode | "unknown" = "unknown"
): Promise<{ transcript: string; detectedLanguage: string; latencyMs: number }> {
  const { headers } = getSarvamAuth();
  const t0 = Date.now();

  const form = new FormData();
  const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || "audio/webm" });
  form.append("file", blob, filename || "recording.webm");
  form.append("model", "saaras:v4");
  form.append("mode", "codemix");
  form.append("language_code", languageCode);

  const res = await fetch(`${SARVAM_BASE}/speech-to-text`, {
    method: "POST",
    headers,
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Saaras v4 STT failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  return {
    transcript: data.transcript || "",
    detectedLanguage: data.language_code || "hi-IN",
    latencyMs: Date.now() - t0,
  };
}

// ---------- 5. SARVAM DICTATE (/v2/dictate) ----------

const INDIAN_FINANCE_VOCAB = [
  { word: "UPI AutoPay", description: "Recurring payment mandate on UPI" },
  { word: "Zepto", description: "Indian quick-commerce grocery app" },
  { word: "Blinkit", description: "Indian quick-commerce delivery app" },
  { word: "Swiggy", description: "Indian food delivery app" },
  { word: "Zomato", description: "Indian food delivery app" },
  { word: "Kirana", description: "Local Indian grocery store" },
  { word: "Dawai", description: "Medicine or pharmacy bill" },
  { word: "Bijli", description: "Electricity bill" },
  { word: "FASTag", description: "Highway toll tag recharge" },
  { word: "80D", description: "Indian health insurance tax deduction section" },
];

export async function dictateClean(
  audioBuffer: Buffer,
  filename: string,
  mimeType: string,
  languageCode: IndianLanguageCode | "auto" = "auto"
): Promise<{ text: string; detectedLanguage: string; latencyMs: number }> {
  const { headers } = getSarvamAuth();
  const t0 = Date.now();

  // Map Odia od-IN -> or-IN for Dictate endpoint compatibility
  const dictateLang = languageCode === "od-IN" ? "or-IN" : languageCode;

  const form = new FormData();
  const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || "audio/webm" });
  form.append("file", blob, filename || "dictation.webm");
  form.append("language_code", dictateLang);
  form.append("mode", "codemix");
  form.append("style", JSON.stringify({ preset: "clean" }));
  form.append("vocabulary", JSON.stringify(INDIAN_FINANCE_VOCAB));

  const res = await fetch(`${SARVAM_BASE}/v2/dictate`, {
    method: "POST",
    headers,
    body: form,
  });

  if (!res.ok) {
    // Graceful fallback to Saaras v4 if audio format differs
    const fallback = await transcribeSaaras(
      audioBuffer,
      filename,
      mimeType,
      languageCode === "auto" ? "unknown" : languageCode
    );
    return {
      text: fallback.transcript,
      detectedLanguage: fallback.detectedLanguage,
      latencyMs: Date.now() - t0,
    };
  }

  const data = await res.json();
  return {
    text: data.transcript || data.text || "",
    detectedLanguage: data.language_code || "hi-IN",
    latencyMs: Date.now() - t0,
  };
}

// ---------- 6. BULBUL v4 FLASH TEXT-TO-SPEECH (/text-to-speech) ----------

export async function synthesizeBulbul(
  text: string,
  languageCode: IndianLanguageCode = "hi-IN",
  speaker = "shubh_enhi_banking",
  pace = 1.03
): Promise<{ audioDataUrl: string; latencyMs: number }> {
  const { headers } = getSarvamAuth();
  const t0 = Date.now();
  const clipped = text.replace(/\s+/g, " ").trim().slice(0, 1400);

  const res = await fetch(`${SARVAM_BASE}/text-to-speech`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify({
      text: clipped,
      language_code: languageCode,
      model: "bulbul:v4-flash",
      speaker,
      pace,
      output_audio_codec: "mp3",
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Bulbul v4 TTS failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const b64 = data?.audios?.[0];
  if (!b64) {
    throw new Error("Bulbul v4 returned empty audio.");
  }

  return {
    audioDataUrl: `data:audio/mpeg;base64,${b64}`,
    latencyMs: Date.now() - t0,
  };
}

// ---------- 7. MAYURA TRANSLATION (/translate) ----------

export async function translateMayura(
  input: string,
  targetLanguageCode: IndianLanguageCode,
  sourceLanguageCode: IndianLanguageCode | "auto" = "auto",
  mode: "formal" | "modern-colloquial" | "code-mixed" = "modern-colloquial"
): Promise<{ translatedText: string; sourceLanguage: string; latencyMs: number }> {
  if (!input.trim() || sourceLanguageCode === targetLanguageCode) {
    return { translatedText: input, sourceLanguage: sourceLanguageCode, latencyMs: 0 };
  }

  const { headers } = getSarvamAuth();
  const t0 = Date.now();

  const res = await fetch(`${SARVAM_BASE}/translate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify({
      input: input.slice(0, 1900),
      source_language_code: sourceLanguageCode,
      target_language_code: targetLanguageCode,
      model: "mayura:v1",
      mode,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Mayura Translate failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  return {
    translatedText: data.translated_text || input,
    sourceLanguage: data.source_language_code || sourceLanguageCode,
    latencyMs: Date.now() - t0,
  };
}
