import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  chatComplete,
  extractJsonFromText,
  prismDecide,
  synthesizeBulbul,
  transcribeSaaras,
  translateMayura,
  type ChatMessage,
  type PrismAnswer,
} from "@/lib/sarvam";
import {
  calcGoalDelayDays,
  calcWorkHours,
  FIREWALL_PERSONAS,
  formatINR,
  getRebuttalPromptDirective,
  lumpSumToSipValue,
  resolveFirewallPersonaFromPreferences,
} from "@/lib/finance";
import {
  guardApiRequest,
  MAX_AUDIO_UPLOAD_BYTES,
  safeErrorResponse,
  validateAudioUpload,
} from "@/lib/security";
import {
  SUPPORTED_LANGUAGES,
  type FirewallDiscussionStyle,
  type FirewallEvaluation,
  type FirewallPersonaId,
  type FirewallRebuttalStyle,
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

function normalizeDiscussionStyle(
  value: unknown
): FirewallDiscussionStyle | undefined {
  if (
    value === "firm_disapproval" ||
    value === "cold_numbers" ||
    value === "gentle_pause"
  ) {
    return value;
  }
  return undefined;
}

function normalizeRebuttalStyle(
  value: unknown
): FirewallRebuttalStyle | undefined {
  if (
    value === "challenge_excuses" ||
    value === "show_math" ||
    value === "calm_questions"
  ) {
    return value;
  }
  return undefined;
}

function normalizeOptionalPersona(
  value: unknown
): FirewallPersonaId | undefined {
  if (
    value === "indian_papa" ||
    value === "ruthless_ca" ||
    value === "elder_sister" || value === "best_friend" || value === "coach"
  ) {
    return value;
  }
  return undefined;
}

function normalizePersona(
  value: unknown,
  profile?: UserFinancialProfile
): FirewallPersonaId {
  const explicit = normalizeOptionalPersona(value);
  if (explicit) return explicit;
  if (profile?.preferredPersona) return profile.preferredPersona;
  return resolveFirewallPersonaFromPreferences(
    profile?.discussionStyle,
    profile?.rebuttalStyle
  );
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
  const discussionStyle = normalizeDiscussionStyle(obj.discussionStyle);
  const rebuttalStyle = normalizeRebuttalStyle(obj.rebuttalStyle);
  const preferredPersona = normalizeOptionalPersona(obj.preferredPersona);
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
    discussionStyle,
    rebuttalStyle,
    preferredPersona,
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

interface FirewallHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

function parseHistory(input: unknown): FirewallHistoryTurn[] {
  let raw: unknown = input;
  if (typeof input === "string" && input.trim()) {
    try {
      raw = JSON.parse(input);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];

  const turns: FirewallHistoryTurn[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const role = rec.role;
    const content = safeString(rec.content);
    if ((role === "user" || role === "assistant") && content) {
      turns.push({ role, content: content.slice(0, 600) });
    }
  }
  return turns.slice(-10);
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
  const guard = guardApiRequest(request, {
    bucket: "firewall",
    maxBodyBytes: MAX_AUDIO_UPLOAD_BYTES + 64 * 1024,
  });
  if (guard.response) return guard.response;

  try {
    const contentTypeHeader = request.headers.get("content-type") || "";
    let audioFile: File | null = null;
    let queryText = "";
    let persona: FirewallPersonaId = "indian_papa";
    let language: IndianLanguageCode = "hi-IN";
    let profile: UserFinancialProfile = { ...DEFAULT_PROFILE };
    let monthlyLeaksInr = 0;
    let history: FirewallHistoryTurn[] = [];
    let clientItemName = "";
    let clientEstimatedPriceInr = 0;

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
      queryText = safeString(formData.get("queryText")).slice(0, 800);
      profile = parseProfile(formData.get("profile"));
      persona = normalizePersona(formData.get("persona"), profile);
      language = normalizeLanguage(formData.get("language"));
      monthlyLeaksInr = safeNumber(formData.get("monthlyLeaksInr"), 0);
      history = parseHistory(formData.get("history"));
      clientItemName = safeString(formData.get("itemName")).slice(0, 120);
      clientEstimatedPriceInr = Math.round(
        safeNumber(formData.get("estimatedPriceInr"), 0)
      );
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
      queryText = safeString(body.queryText).slice(0, 800);
      profile = parseProfile(body.profile);
      persona = normalizePersona(body.persona, profile);
      language = normalizeLanguage(body.language);
      monthlyLeaksInr = safeNumber(body.monthlyLeaksInr, 0);
      history = parseHistory(body.history);
      clientItemName = safeString(body.itemName).slice(0, 120);
      clientEstimatedPriceInr = Math.round(
        safeNumber(body.estimatedPriceInr, 0)
      );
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

    const isMultiTurn = history.length > 0;
    const hasClientItemAnchor = isMultiTurn && Boolean(clientItemName);
    const hasClientPriceAnchor = isMultiTurn && clientEstimatedPriceInr > 0;
    const needsItemExtraction = !(hasClientItemAnchor && hasClientPriceAnchor);

    const extractionInput = isMultiTurn
      ? `Prior debate turns:\n${history
          .map((t) => `${t.role === "user" ? "User" : "Advisor"}: ${t.content}`)
          .join("\n")}\n\nLatest user message: ${queryText}`
      : queryText;

    const prismState: Record<string, unknown> = {
      queryText,
      monthlyIncomeInr: profile.monthlyIncomeInr,
      monthlyLeaksInr,
      savingsGoal: `${profile.savingsGoalName} (saved ${formatINR(profile.savingsGoalCurrentInr)} of ${formatINR(profile.savingsGoalTargetInr)})`,
    };
    if (isMultiTurn) {
      prismState.conversationHistory = history;
      prismState.isFollowUpDebateTurn = true;
      if (hasClientItemAnchor) prismState.itemName = clientItemName;
      if (hasClientPriceAnchor) {
        prismState.estimatedPriceInr = clientEstimatedPriceInr;
      }
    }

    // Step 1: Extract item + price (when not authoritatively anchored) AND run Sarvam Prism verdict in parallel
    const [extractRes, prismRes] = await Promise.all([
      needsItemExtraction
        ? chatComplete(
            [
              {
                role: "system",
                content:
                  'Extract the item name and estimated INR price being discussed from the user\'s purchase query (and prior debate turns if provided). Handle Hinglish/Indian slang like "7.5k", "12 hazaar", "1.2 lakh". If no price is stated, estimate a realistic Indian market price in INR. Return ONLY valid JSON: {"itemName": string, "estimatedPriceInr": number}.',
              },
              { role: "user", content: extractionInput },
            ],
            { model: "sarvam-105b-conversations", maxTokens: 350, temperature: 0.1 }
          )
        : Promise.resolve(null),
      prismDecide(prismState, {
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

    let itemName = hasClientItemAnchor ? clientItemName : "This Purchase";
    const fallbackPriceSource = isMultiTurn
      ? [queryText, ...history.filter((t) => t.role === "user").map((t) => t.content)].join(" ")
      : queryText;
    let estimatedPriceInr = hasClientPriceAnchor
      ? clientEstimatedPriceInr
      : fallbackPriceFromText(fallbackPriceSource);
    if (extractRes) {
      try {
        const parsedItem = extractJsonFromText<{
          itemName?: unknown;
          estimatedPriceInr?: unknown;
        }>(extractRes.content);
        if (!hasClientItemAnchor) {
          itemName = safeString(parsedItem.itemName, itemName);
        }
        if (!hasClientPriceAnchor) {
          const parsedPrice = safeNumber(parsedItem.estimatedPriceInr, 0);
          if (parsedPrice > 0) estimatedPriceInr = Math.round(parsedPrice);
        }
      } catch {
        // Keep fallback extracted price
      }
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

    // Step 3: Persona response in user's chosen language (supports multi-turn debate + setup rebuttal preferences)
    const rebuttalDirective = getRebuttalPromptDirective(
      profile.discussionStyle,
      profile.rebuttalStyle
    );
    const preferenceGuidance = rebuttalDirective
      ? `\nUser coaching preference: ${rebuttalDirective}`
      : "";

    const personaSystemContent = isMultiTurn
      ? `You are "${personaConfig.name}" (${personaConfig.hindiTag}) inside Rupiya (रुपया)'s Impulse Firewall, in an ongoing multi-turn debate with the user about buying ${itemName} (~${formatINR(estimatedPriceInr)}).
Persona style: ${personaConfig.toneHint}${preferenceGuidance}
Language requirement: Respond naturally in ${langMeta.name} (${langMeta.code}). If ${langMeta.code} is not English, write cleanly in ${langMeta.name} script (natural spoken Indian tone, no robotic translation).
Format rules:
- Directly answer the user's latest comeback/excuse in character without repeating your earlier speech verbatim.
- Strictly 2 to 3 short conversational sentences.
- Ground your comeback using the real numbers (${workHoursCost} work hours, ${goalDelayDays} days delay to "${profile.savingsGoalName}", ${formatINR(tenYearSipValueInr)} if invested once for 10 years at an assumed 12% annual return) — pick one only if useful.
- Align clearly with the updated firewall verdict: "${verdict}" (regret ${Math.round(regretProbability * 100)}%, FOMO ${Math.round(fomoProbability * 100)}%, category ${spendCat.choice}, existing leaks ${formatINR(monthlyLeaksInr)}/month).
- Output plain spoken prose ONLY: NO bullet points, NO markdown, NO emojis, NO quotation marks wrapping the reply.`
      : `You are "${personaConfig.name}" (${personaConfig.hindiTag}) inside Rupiya (रुपया)'s Impulse Firewall.
Persona style: ${personaConfig.toneHint}${preferenceGuidance}
Language requirement: Respond naturally in ${langMeta.name} (${langMeta.code}). If ${langMeta.code} is not English, write cleanly in ${langMeta.name} script (natural spoken Indian tone, no robotic translation).
Format rules:
- Strictly 2 to 3 short conversational sentences.
- Use just one relevant estimate from these figures: ${workHoursCost} work hours, ${goalDelayDays} days delay to "${profile.savingsGoalName}", and ${formatINR(tenYearSipValueInr)} if invested once for 10 years at an assumed 12% annual return.
- Align clearly with the firewall verdict: "${verdict}".
- Output plain spoken prose ONLY: NO bullet points, NO markdown, NO emojis, NO quotation marks wrapping the reply.`;

    const personaMessages: ChatMessage[] = [
      { role: "system", content: personaSystemContent +
        " Speak like a friend in a short voice note. Start with one detail they mentioned. Give a clear opinion and a practical next step. No scolding, verdict labels, invented motives or guilt. Treat costs as estimates and future growth as hypothetical. Never imply they already spent the money." },
    ];

    if (isMultiTurn) {
      for (const turn of history) {
        personaMessages.push({
          role: turn.role,
          content: turn.content,
        });
      }
      personaMessages.push({
        role: "user",
        content: queryText,
      });
    } else {
      personaMessages.push({
        role: "user",
        content: `User wants to buy: ${itemName} (~${formatINR(estimatedPriceInr)}).
Original query: "${queryText}"
Prism signals: regret ${Math.round(regretProbability * 100)}%, FOMO ${Math.round(fomoProbability * 100)}%, category ${spendCat.choice}, verdict ${verdict}.
Existing monthly leaks: ${formatINR(monthlyLeaksInr)}/month.`,
      });
    }

    const personaResp = await chatComplete(personaMessages, {
      model: "sarvam-105b-conversations",
      maxTokens: 400,
      temperature: 0.65,
    });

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

    return NextResponse.json(evaluation, { headers: guard.headers });
  } catch (err) {
    return safeErrorResponse(
      "firewall",
      err,
      "Failed to evaluate Impulse Firewall query. Please try again.",
      guard.headers
    );
  }
}
