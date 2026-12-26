import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  chatComplete,
  extractJsonFromText,
  prismDecide,
  synthesizeBulbul,
  transcribeSaaras,
  translateMayura,
  type PrismAnswer,
} from "@/lib/sarvam";
import {
  calcGoalDelayDays,
  calcWorkHours,
  FIREWALL_PERSONAS,
  formatINR,
  lumpSumToSipValue,
} from "@/lib/finance";
import {
  SUPPORTED_LANGUAGES,
  type FirewallEvaluation,
  type FirewallPersonaId,
  type IndianLanguageCode,
  type SarvamProductTag,
  type UserFinancialProfile,
} from "@/types/chupkese";

export const runtime = "nodejs";
export const maxDuration = 60;

const VALID_LANGUAGES = new Set<IndianLanguageCode>(
  SUPPORTED_LANGUAGES.map((l) => l.code)
);

const DEFAULT_PROFILE: UserFinancialProfile = {
  monthlyIncomeInr: 85000,
  monthlyWorkHours: 176,
  savingsGoalName: "Emergency & Travel Fund",
  savingsGoalTargetInr: 200000,
  savingsGoalCurrentInr: 65000,
};

function normalizeLanguage(value: unknown): IndianLanguageCode {
  if (typeof value === "string" && VALID_LANGUAGES.has(value as IndianLanguageCode)) {
    return value as IndianLanguageCode;
  }
  return "hi-IN";
}

function normalizePersona(value: unknown): FirewallPersonaId {
  if (
    value === "indian_papa" ||
    value === "ruthless_ca" ||
    value === "elder_sister"
  ) {
    return value;
  }
  return "indian_papa";
}

function safeNumber(value: unknown, fallback: number): number {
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

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0.5;
  return Math.max(0, Math.min(1, Number(n.toFixed(4))));
}

function addProduct(list: SarvamProductTag[], tag: SarvamProductTag): void {
  if (!list.includes(tag)) list.push(tag);
}

function parseProfile(input: unknown): UserFinancialProfile {
  let obj: Record<string, unknown> | null = null;
  if (typeof input === "string" && input.trim()) {
    try {
      obj = JSON.parse(input) as Record<string, unknown>;
    } catch {
      obj = null;
    }
  } else if (input && typeof input === "object") {
    obj = input as Record<string, unknown>;
  }

  if (!obj) return { ...DEFAULT_PROFILE };
  return {
    monthlyIncomeInr: Math.max(
      10000,
      safeNumber(obj.monthlyIncomeInr, DEFAULT_PROFILE.monthlyIncomeInr)
    ),
    monthlyWorkHours: Math.max(
      40,
      safeNumber(obj.monthlyWorkHours, DEFAULT_PROFILE.monthlyWorkHours)
    ),
    savingsGoalName: safeString(
      obj.savingsGoalName,
      DEFAULT_PROFILE.savingsGoalName
    ),
    savingsGoalTargetInr: Math.max(
      1000,
      safeNumber(obj.savingsGoalTargetInr, DEFAULT_PROFILE.savingsGoalTargetInr)
    ),
    savingsGoalCurrentInr: safeNumber(
      obj.savingsGoalCurrentInr,
      DEFAULT_PROFILE.savingsGoalCurrentInr
    ),
  };
}

function extractNoul(answer: PrismAnswer | undefined, fallback: number): number {
  if (answer && answer.type === "noul") return clamp01(answer.noul);
  return fallback;
}

function extractChoice(
  answer: PrismAnswer | undefined,
  fallbackChoice: string
): { choice: string; probabilities: Record<string, number> } {
  if (answer && answer.type === "choice") {
    return {
      choice: answer.choice || fallbackChoice,
      probabilities: answer.probabilities || {},
    };
  }
  return { choice: fallbackChoice, probabilities: {} };
}

function normalizeVerdict(raw: string): FirewallEvaluation["prism"]["verdict"] {
  if (raw === "approve" || raw === "cooldown_48h" || raw === "hard_block") {
    return raw;
  }
  return "cooldown_48h";
}

function fallbackPriceFromText(text: string): number {
  const lakhMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac)/i);
  if (lakhMatch) return Math.round(Number(lakhMatch[1]) * 100000);
  const kMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:k|hazaar|hazar|thousand)\b/i);
  if (kMatch) return Math.round(Number(kMatch[1]) * 1000);
  const numMatch = text.match(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d{3,7})/i);
  if (numMatch) {
    const parsed = Number(numMatch[1].replace(/,/g, ""));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 4999;
}

export async function POST(request: NextRequest) {
  try {
    const contentTypeHeader = request.headers.get("content-type") || "";
    let audioFile: File | null = null;
    let queryText = "";
    let persona: FirewallPersonaId = "indian_papa";
    let language: IndianLanguageCode = "hi-IN";
    let profile: UserFinancialProfile = { ...DEFAULT_PROFILE };
    let monthlyLeaksInr = 0;

    if (contentTypeHeader.includes("multipart/form-data")) {
      const formData = await request.formData();
      const audioEntry = formData.get("audio");
      if (audioEntry instanceof File && audioEntry.size > 0) {
        audioFile = audioEntry;
      }
      queryText = safeString(formData.get("queryText"));
      persona = normalizePersona(formData.get("persona"));
      language = normalizeLanguage(formData.get("language"));
      profile = parseProfile(formData.get("profile"));
      monthlyLeaksInr = safeNumber(formData.get("monthlyLeaksInr"), 0);
    } else {
      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return NextResponse.json(
          { error: "Invalid JSON request body." },
          { status: 400 }
        );
      }
      queryText = safeString(body.queryText);
      persona = normalizePersona(body.persona);
      language = normalizeLanguage(body.language);
      profile = parseProfile(body.profile);
      monthlyLeaksInr = safeNumber(body.monthlyLeaksInr, 0);
    }

    const productsUsed: SarvamProductTag[] = [];
    let detectedLanguage: string = language;

    if (audioFile) {
      const buffer = Buffer.from(await audioFile.arrayBuffer());
      const stt = await transcribeSaaras(
        buffer,
        audioFile.name || "firewall-query.webm",
        audioFile.type || "audio/webm",
        language === "en-IN" ? "unknown" : language
      );
      addProduct(productsUsed, "Saaras v4");
      if (stt.transcript.trim()) {
        queryText = stt.transcript.trim();
      }
      if (stt.detectedLanguage) {
        detectedLanguage = stt.detectedLanguage;
      }
    }

    if (!queryText.trim()) {
      return NextResponse.json(
        { error: "Please speak or enter the item you are thinking of buying." },
        { status: 400 }
      );
    }

    const personaConfig =
      FIREWALL_PERSONAS.find((p) => p.id === persona) ?? FIREWALL_PERSONAS[0];
    const langMeta =
      SUPPORTED_LANGUAGES.find((l) => l.code === language) ??
      SUPPORTED_LANGUAGES[0];

    // Step 1: Extract item + price AND run Sarvam Prism verdict in parallel
    const [extractRes, prismRes] = await Promise.all([
      chatComplete(
        [
          {
            role: "system",
            content:
              'Extract the item name and estimated INR price from the user\'s purchase query. Handle Hinglish/Indian slang like "7.5k", "12 hazaar", "1.2 lakh". If no price is stated, estimate a realistic Indian market price in INR. Return ONLY valid JSON: {"itemName": string, "estimatedPriceInr": number}.',
          },
          { role: "user", content: queryText },
        ],
        { model: "sarvam-105b-conversations", maxTokens: 350, temperature: 0.1 }
      ),
      prismDecide(
        {
          queryText,
          monthlyIncomeInr: profile.monthlyIncomeInr,
          monthlyLeaksInr,
          savingsGoal: `${profile.savingsGoalName} (saved ${formatINR(profile.savingsGoalCurrentInr)} of ${formatINR(profile.savingsGoalTargetInr)})`,
        },
        {
          will_regret: {
            type: "noul",
            instructions:
              "Will this Indian consumer likely regret this purchase within 30 days?",
          },
          fomo_manipulation: {
            type: "noul",
            instructions:
              "Is this purchase driven by flash-sale FOMO, discount illusion, social pressure, or marketing urgency?",
          },
          spend_category: {
            type: "choice",
            instructions: "Classify the nature of this intended purchase.",
            criteria: {
              essential: "Necessary everyday need",
              planned: "Thoughtful planned upgrade",
              impulse: "Emotional or discount-driven impulse buy",
            },
          },
          verdict: {
            type: "choice",
            instructions:
              "Recommend the best Impulse Firewall verdict based on the user's income, existing leaks, and savings goal.",
            criteria: {
              approve: "Safe to buy now",
              cooldown_48h: "Park in 48-hour cooldown vault",
              hard_block: "Strongly advise skipping this purchase",
            },
          },
        }
      ),
    ]);

    addProduct(productsUsed, "Sarvam 105B");
    addProduct(productsUsed, "Sarvam Prism");

    let itemName = "This Purchase";
    let estimatedPriceInr = fallbackPriceFromText(queryText);
    try {
      const parsedItem = extractJsonFromText<{
        itemName?: unknown;
        estimatedPriceInr?: unknown;
      }>(extractRes.content);
      itemName = safeString(parsedItem.itemName, itemName);
      const parsedPrice = safeNumber(parsedItem.estimatedPriceInr, 0);
      if (parsedPrice > 0) estimatedPriceInr = Math.round(parsedPrice);
    } catch {
      // Keep fallback extracted price
    }

    const regretProbability = extractNoul(prismRes.answers.will_regret, 0.72);
    const fomoProbability = extractNoul(prismRes.answers.fomo_manipulation, 0.68);
    const spendCat = extractChoice(prismRes.answers.spend_category, "impulse");
    const verdictInfo = extractChoice(prismRes.answers.verdict, "cooldown_48h");
    const verdict = normalizeVerdict(verdictInfo.choice);

    // Step 2: Deterministic financial reality check
    const workHoursCost = calcWorkHours(
      estimatedPriceInr,
      profile.monthlyIncomeInr,
      profile.monthlyWorkHours
    );
    const goalDelayDays = calcGoalDelayDays(
      estimatedPriceInr,
      profile.monthlyIncomeInr
    );
    const tenYearSipValueInr = lumpSumToSipValue(estimatedPriceInr);

    // Step 3: Persona response in user's chosen language
    const personaResp = await chatComplete(
      [
        {
          role: "system",
          content: `You are "${personaConfig.name}" (${personaConfig.hindiTag}) inside Rupiya (रुपया)'s Impulse Firewall.
Persona style: ${personaConfig.toneHint}
Language requirement: Respond naturally in ${langMeta.name} (${langMeta.code}). If ${langMeta.code} is not English, write cleanly in ${langMeta.name} script (natural spoken Indian tone, no robotic translation).
Format rules:
- Strictly 2 to 3 punchy spoken sentences.
- Reference ALL THREE exact numbers: ${workHoursCost} work hours, ${goalDelayDays} days delay to "${profile.savingsGoalName}", and ${formatINR(tenYearSipValueInr)} in a 10-year 12% SIP.
- Align clearly with the firewall verdict: "${verdict}".
- Output plain spoken prose ONLY: NO bullet points, NO markdown, NO emojis, NO quotation marks wrapping the reply.`,
        },
        {
          role: "user",
          content: `User wants to buy: ${itemName} (~${formatINR(estimatedPriceInr)}).
Original query: "${queryText}"
Prism signals: regret ${Math.round(regretProbability * 100)}%, FOMO ${Math.round(fomoProbability * 100)}%, category ${spendCat.choice}, verdict ${verdict}.
Existing monthly leaks: ${formatINR(monthlyLeaksInr)}/month.`,
        },
      ],
      { model: "sarvam-105b-conversations", maxTokens: 400, temperature: 0.65 }
    );

    const personaResponseNative = personaResp.content
      .replace(/[*#_`~]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    // Step 4: English version + Bulbul v4 Flash audio in parallel
    const [englishResult, ttsResult] = await Promise.all([
      language === "en-IN"
        ? Promise.resolve<{ text: string; usedMayura: boolean }>({
            text: personaResponseNative,
            usedMayura: false,
          })
        : translateMayura(
            personaResponseNative,
            "en-IN",
            language,
            "modern-colloquial"
          )
            .then((r) => ({
              text: r.translatedText || personaResponseNative,
              usedMayura: true,
            }))
            .catch(() => ({ text: personaResponseNative, usedMayura: false })),
      (async (): Promise<string | null> => {
        try {
          const tts = await synthesizeBulbul(
            personaResponseNative,
            language,
            personaConfig.speaker
          );
          return tts.audioDataUrl;
        } catch {
          // Fallback to language's default speaker if character speaker isn't supported for that language
          if (langMeta.defaultSpeaker !== personaConfig.speaker) {
            try {
              const ttsFallback = await synthesizeBulbul(
                personaResponseNative,
                language,
                langMeta.defaultSpeaker
              );
              return ttsFallback.audioDataUrl;
            } catch {
              return null;
            }
          }
          return null;
        }
      })(),
    ]);

    if (englishResult.usedMayura) {
      addProduct(productsUsed, "Mayura");
    }
    if (ttsResult) {
      addProduct(productsUsed, "Bulbul v4 Flash");
    }

    const evaluation: FirewallEvaluation = {
      id: `fw_${crypto.randomUUID().slice(0, 8)}`,
      queryText,
      detectedLanguage,
      itemName,
      estimatedPriceInr,
      workHoursCost,
      goalDelayDays,
      tenYearSipValueInr,
      persona,
      prism: {
        regretProbability,
        fomoProbability,
        spendCategory: spendCat.choice,
        verdict,
        verdictProbabilities: verdictInfo.probabilities,
        latencyMs: prismRes.latencyMs,
      },
      personaResponseNative,
      personaResponseEnglish: englishResult.text,
      audioDataUrl: ttsResult,
      productsUsed,
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json(evaluation);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to evaluate Impulse Firewall query.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
