"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Loader2,
  Mic,
  Pause,
  Play,
  Square,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useChupkeSe } from "@/lib/store";
import {
  FIREWALL_PERSONAS,
  formatINR,
  formatINRCompact,
} from "@/lib/finance";
import { DEMO_FIREWALL_PRESETS } from "@/lib/demo-packs";
import {
  SUPPORTED_LANGUAGES,
  type FirewallEvaluation,
  type FirewallPersonaId,
  type IndianLanguageCode,
} from "@/types/chupkese";

interface QuickFirewallSample {
  id: string;
  label: string;
  language: IndianLanguageCode;
  persona: FirewallPersonaId;
  text: string;
}

const QUICK_SAMPLES: QuickFirewallSample[] = [
  {
    id: DEMO_FIREWALL_PRESETS[0].id,
    label: "₹7.5k Jacket",
    language: DEMO_FIREWALL_PRESETS[0].language,
    persona: DEMO_FIREWALL_PRESETS[0].persona,
    text: DEMO_FIREWALL_PRESETS[0].text,
  },
  {
    id: DEMO_FIREWALL_PRESETS[1].id,
    label: "₹42k Phone EMI",
    language: DEMO_FIREWALL_PRESETS[1].language,
    persona: DEMO_FIREWALL_PRESETS[1].persona,
    text: DEMO_FIREWALL_PRESETS[1].text,
  },
  {
    id: DEMO_FIREWALL_PRESETS[2].id,
    label: "₹8.5k Keyboard",
    language: DEMO_FIREWALL_PRESETS[2].language,
    persona: DEMO_FIREWALL_PRESETS[2].persona,
    text: DEMO_FIREWALL_PRESETS[2].text,
  },
  {
    id: "sneakers-3200",
    label: "₹3.2k Sneakers",
    language: "en-IN",
    persona: "indian_papa",
    text: "Thinking of buying ₹3,200 sneakers on a weekend flash sale even though my current pair is fine. Should I buy them?",
  },
];

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getVerdictMeta(verdict: FirewallEvaluation["prism"]["verdict"]) {
  if (verdict === "hard_block") {
    return {
      label: "Skip It",
      badgeClass: "bg-[#FBF0EE] text-[#B33A2A] border-[#EFCBC5]",
    };
  }
  if (verdict === "approve") {
    return {
      label: "Okay to Buy",
      badgeClass: "bg-[#EBF2EA] text-[#3A5A40] border-[#C5D7C2]",
    };
  }
  return {
    label: "48h Cooldown",
    badgeClass: "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]",
  };
}

function formatRemainingCooldown(
  unlocksAtIso: string,
  nowMs: number | null
): string {
  if (nowMs === null) return "48h left";
  const diffMs = new Date(unlocksAtIso).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return "Ready";
  const hours = Math.ceil(diffMs / 3600000);
  return `${hours}h left`;
}

export default function FirewallPage() {
  const {
    language,
    profile,
    updateProfile,
    totalMonthlyLeaksInr,
    cooldowns,
    addCooldown,
    resolveCooldown,
    firewallHistory,
    addFirewallEvaluation,
  } = useChupkeSe();

  const [selectedPersona, setSelectedPersona] =
    useState<FirewallPersonaId>("indian_papa");
  const [langOverride, setLangOverride] =
    useState<IndianLanguageCode | null>(null);
  const selectedLang = langOverride ?? language;
  const [queryText, setQueryText] = useState("");
  const [selectedEval, setSelectedEval] = useState<FirewallEvaluation | null>(
    null
  );
  const activeEval = selectedEval ?? firewallHistory[0] ?? null;
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parkedEvalIds, setParkedEvalIds] = useState<Record<string, boolean>>(
    {}
  );

  // Compact income editor
  const [editingReality, setEditingReality] = useState(false);
  const [draftIncome, setDraftIncome] = useState(
    String(profile.monthlyIncomeInr)
  );
  const [draftHours, setDraftHours] = useState(
    String(profile.monthlyWorkHours)
  );
  const [draftGoalName, setDraftGoalName] = useState(profile.savingsGoalName);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Bulbul audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioCurrent, setAudioCurrent] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);

  // Hydration-safe clock for cooldown countdowns
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const tick = setTimeout(() => setNowMs(Date.now()), 0);
    const id = setInterval(() => setNowMs(Date.now()), 60000);
    return () => {
      clearTimeout(tick);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !activeEval?.audioDataUrl) return;
    audio.src = activeEval.audioDataUrl;
    audio.load();

    const ageMs = Date.now() - new Date(activeEval.createdAt).getTime();
    if (ageMs < 15000) {
      const playPromise = audio.play();
      if (playPromise) {
        playPromise
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    }
  }, [activeEval]);

  const toggleAudioPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeEval?.audioDataUrl) return;
    if (audio.paused) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [activeEval]);

  const evaluateText = useCallback(
    async (
      textToCheck: string,
      personaOverride?: FirewallPersonaId,
      langParam?: IndianLanguageCode
    ) => {
      const trimmed = textToCheck.trim();
      if (!trimmed) {
        setErrorMsg("Enter an item and price to check.");
        return;
      }

      const personaToUse = personaOverride ?? selectedPersona;
      const langToUse = langParam ?? selectedLang;

      setLoading(true);
      setErrorMsg(null);
      setMicError(null);

      try {
        const response = await fetch("/api/firewall", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            queryText: trimmed,
            persona: personaToUse,
            language: langToUse,
            profile,
            monthlyLeaksInr: totalMonthlyLeaksInr,
          }),
        });

        const data = (await response.json()) as FirewallEvaluation & {
          error?: string;
        };

        if (!response.ok || data.error) {
          throw new Error(data.error || "Could not evaluate this purchase.");
        }

        setIsPlaying(false);
        setAudioCurrent(0);
        setAudioDuration(0);
        setSelectedEval(data);
        addFirewallEvaluation(data);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Could not check spend."
        );
      } finally {
        setLoading(false);
      }
    },
    [
      selectedPersona,
      selectedLang,
      profile,
      totalMonthlyLeaksInr,
      addFirewallEvaluation,
    ]
  );

  const evaluateAudioBlob = useCallback(
    async (blob: Blob) => {
      setLoading(true);
      setErrorMsg(null);

      try {
        const formData = new FormData();
        const ext = blob.type.includes("mp4") ? "m4a" : "webm";
        formData.append(
          "audio",
          new File([blob], `impulse-query.${ext}`, {
            type: blob.type || "audio/webm",
          })
        );
        formData.append("persona", selectedPersona);
        formData.append("language", selectedLang);
        formData.append("profile", JSON.stringify(profile));
        formData.append("monthlyLeaksInr", String(totalMonthlyLeaksInr));

        const response = await fetch("/api/firewall", {
          method: "POST",
          body: formData,
        });

        const data = (await response.json()) as FirewallEvaluation & {
          error?: string;
        };

        if (!response.ok || data.error) {
          throw new Error(data.error || "Voice check failed.");
        }

        setQueryText(data.queryText);
        setIsPlaying(false);
        setAudioCurrent(0);
        setAudioDuration(0);
        setSelectedEval(data);
        addFirewallEvaluation(data);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Voice check failed."
        );
      } finally {
        setLoading(false);
      }
    },
    [
      selectedPersona,
      selectedLang,
      profile,
      totalMonthlyLeaksInr,
      addFirewallEvaluation,
    ]
  );

  const stopRecording = useCallback(() => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(async () => {
    setMicError(null);
    setErrorMsg(null);

    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicError("Mic unavailable in this browser. Type your purchase below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        if (chunks.length > 0) {
          const blob = new Blob(chunks, {
            type: recorder.mimeType || "audio/webm",
          });
          if (blob.size > 0) {
            void evaluateAudioBlob(blob);
          }
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      setMicError("Mic permission denied. Type your purchase below.");
      setIsRecording(false);
    }
  }, [evaluateAudioBlob]);

  const handleSampleClick = (sample: QuickFirewallSample) => {
    setSelectedPersona(sample.persona);
    setLangOverride(sample.language);
    setQueryText(sample.text);
    void evaluateText(sample.text, sample.persona, sample.language);
  };

  const handleToggleEditReality = () => {
    if (!editingReality) {
      setDraftIncome(String(profile.monthlyIncomeInr));
      setDraftHours(String(profile.monthlyWorkHours));
      setDraftGoalName(profile.savingsGoalName);
    }
    setEditingReality((prev) => !prev);
  };

  const handleSaveReality = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      monthlyIncomeInr: Math.round(Math.max(10000, Number(draftIncome) || 75000)),
      monthlyWorkHours: Math.round(
        Math.max(40, Math.min(350, Number(draftHours) || 176))
      ),
      savingsGoalName: draftGoalName.trim() || "Emergency Fund",
    });
    setEditingReality(false);
  };

  const handleParkInCooldown = () => {
    if (!activeEval || parkedEvalIds[activeEval.id]) return;
    addCooldown({
      itemName: activeEval.itemName,
      priceInr: activeEval.estimatedPriceInr,
      personaUsed: activeEval.persona,
      regretProbability: activeEval.prism.regretProbability,
    });
    setParkedEvalIds((prev) => ({ ...prev, [activeEval.id]: true }));
  };

  const sortedCooldowns = useMemo(() => {
    const cooling = cooldowns.filter((c) => c.status === "cooling");
    const resolved = cooldowns.filter((c) => c.status !== "cooling");
    return [...cooling, ...resolved];
  }, [cooldowns]);

  const verdictMeta = activeEval
    ? getVerdictMeta(activeEval.prism.verdict)
    : null;

  const isAlreadyParked = activeEval
    ? Boolean(parkedEvalIds[activeEval.id])
    : false;

  const regretPct = activeEval
    ? Math.round(activeEval.prism.regretProbability * 100)
    : 0;
  const fomoPct = activeEval
    ? Math.round(activeEval.prism.fomoProbability * 100)
    : 0;

  const audioProgressPct =
    audioDuration > 0
      ? Math.min(100, Math.round((audioCurrent / audioDuration) * 100))
      : 0;

  return (
    <AppShell title="Firewall">
      <div className="space-y-5">
        {/* 1. Persona Switcher — 3 Crisp Horizontal Pills */}
        <section aria-label="Persona" className="flex flex-wrap gap-2">
          {FIREWALL_PERSONAS.map((persona) => {
            const active = selectedPersona === persona.id;
            return (
              <button
                key={persona.id}
                type="button"
                onClick={() => setSelectedPersona(persona.id)}
                className={`min-h-[38px] px-4 rounded-full text-[13px] font-medium border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#16221B] text-[#F4F2EC] border-[#16221B]"
                    : "bg-[#FDFCF9] text-[#3F4F45] border-[#D8D5CA] hover:border-[#344E41] hover:text-[#16221B]"
                }`}
              >
                {persona.name}
              </button>
            );
          })}
        </section>

        {/* 2. Compact Dark Voice Hero */}
        <section className="forest-dark-card p-4 sm:p-6 space-y-5">
          {/* Top corner controls: Reply language + tiny Income · Edit */}
          <div className="flex items-center justify-between gap-2">
            <select
              aria-label="Reply language"
              value={selectedLang}
              onChange={(e) =>
                setLangOverride(e.target.value as IndianLanguageCode)
              }
              className="h-8 px-2.5 rounded-[8px] bg-[#16221B]/80 border border-[#344E41] text-[12px] text-[#DAD7CD] focus:outline-none focus:border-[#A3B18A]"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option
                  key={lang.code}
                  value={lang.code}
                  className="bg-[#16221B] text-[#F4F2EC]"
                >
                  {lang.nativeName}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleToggleEditReality}
              className="h-8 px-2.5 rounded-[8px] bg-[#16221B]/70 border border-[#344E41] hover:border-[#588157] text-[12px] text-[#DAD7CD] tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Income {formatINRCompact(profile.monthlyIncomeInr)}</span>
              <span className="text-[#588157]">·</span>
              <span className="text-[#A3B18A]">
                {editingReality ? "Close" : "Edit"}
              </span>
            </button>
          </div>

          {/* Inline Compact Income Editor */}
          {editingReality && (
            <form
              onSubmit={handleSaveReality}
              className="rounded-[10px] bg-[#16221B]/80 border border-[#344E41] p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[11px] text-[#A3B18A] mb-1">
                  Income (₹/mo)
                </label>
                <input
                  type="number"
                  min={10000}
                  step={1000}
                  value={draftIncome}
                  onChange={(e) => setDraftIncome(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-[7px] bg-[#22352B] border border-[#344E41] text-[13px] tabular-nums text-[#F4F2EC] focus:outline-none focus:border-[#A3B18A]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A3B18A] mb-1">
                  Hours / mo
                </label>
                <input
                  type="number"
                  min={40}
                  max={350}
                  value={draftHours}
                  onChange={(e) => setDraftHours(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-[7px] bg-[#22352B] border border-[#344E41] text-[13px] tabular-nums text-[#F4F2EC] focus:outline-none focus:border-[#A3B18A]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A3B18A] mb-1">
                  Goal
                </label>
                <input
                  type="text"
                  value={draftGoalName}
                  onChange={(e) => setDraftGoalName(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-[7px] bg-[#22352B] border border-[#344E41] text-[13px] text-[#F4F2EC] focus:outline-none focus:border-[#A3B18A]"
                />
              </div>
              <button
                type="submit"
                className="h-9 px-3 rounded-[7px] bg-[#A3B18A] hover:bg-[#B8C5A2] text-[#16221B] text-[12.5px] font-semibold cursor-pointer"
              >
                Save
              </button>
            </form>
          )}

          {/* Centered Big Clean Mic Button */}
          <div className="flex flex-col items-center py-2">
            <button
              type="button"
              disabled={loading}
              onClick={isRecording ? stopRecording : () => void startRecording()}
              aria-label={isRecording ? "Stop listening" : "Tap to speak"}
              className={`h-16 w-16 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 ${
                isRecording
                  ? "bg-[#B33A2A] text-[#F4F2EC] ring-8 ring-[#B33A2A]/30 animate-pulse"
                  : "bg-[#588157] hover:bg-[#6A9369] text-[#F4F2EC] ring-8 ring-[#A3B18A]/20"
              }`}
            >
              {isRecording ? (
                <Square className="h-5 w-5 fill-current" strokeWidth={1.8} />
              ) : (
                <Mic className="h-6 w-6" strokeWidth={1.8} />
              )}
            </button>
            <span className="mt-3 text-[13px] font-medium text-[#DAD7CD] tabular-nums">
              {isRecording
                ? `Listening... ${formatSeconds(recordSeconds)}`
                : "Tap to speak"}
            </span>
          </div>

          {/* Single-line Input + Check */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void evaluateText(queryText);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="₹7,500 jacket on 50% off..."
              className="flex-1 min-w-0 h-11 px-3.5 rounded-[10px] bg-[#16221B]/85 border border-[#344E41] focus:border-[#A3B18A] text-[13.5px] text-[#F4F2EC] placeholder:text-[#A3B18A]/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !queryText.trim()}
              className="h-11 px-4 sm:px-5 rounded-[10px] bg-[#DAD7CD] hover:bg-[#EAE7DF] disabled:opacity-50 text-[#16221B] text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
              ) : (
                <span>Check</span>
              )}
            </button>
          </form>

          {/* 4 Tiny 1-Line Sample Chips */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={loading}
                onClick={() => handleSampleClick(sample)}
                className="h-8 px-3 rounded-full bg-[#16221B]/75 border border-[#344E41] hover:border-[#A3B18A] text-[12px] text-[#DAD7CD] hover:text-[#F4F2EC] transition-colors cursor-pointer disabled:opacity-50"
              >
                {sample.label}
              </button>
            ))}
          </div>

          {(micError || errorMsg) && (
            <div className="rounded-[9px] bg-[#B33A2A]/25 border border-[#EFCBC5]/40 px-3 py-2 text-[12.5px] text-[#FBF0EE] flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 min-w-0">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.7} />
                <span className="truncate">{micError || errorMsg}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setMicError(null);
                  setErrorMsg(null);
                }}
                aria-label="Dismiss error"
                className="shrink-0 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </section>

        {/* Loading Bar */}
        {loading && (
          <div className="editorial-card px-4 py-3.5 flex items-center gap-2.5 text-[13px] font-medium text-[#284B45] border-[#BFD7D2]">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" strokeWidth={2} />
            <span>Checking spend...</span>
          </div>
        )}

        {/* 3. Verdict Card */}
        {activeEval && verdictMeta && !loading && (
          <section className="editorial-card p-4 sm:p-5 space-y-4">
            {/* Top Row: Verdict Pill + Item & Hero Amount */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[12px] font-semibold ${verdictMeta.badgeClass}`}
                >
                  {verdictMeta.label}
                </span>
                <h2 className="text-[16px] font-semibold text-[#16221B] truncate">
                  {activeEval.itemName}
                </h2>
              </div>
              <div className="font-display tabular-nums text-[26px] sm:text-[30px] font-semibold tracking-[-0.02em] text-[#16221B] leading-none shrink-0">
                {formatINR(activeEval.estimatedPriceInr)}
              </div>
            </div>

            {/* 3 Crisp Inline Numbers */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] tabular-nums text-[#3F4F45] py-2.5 border-y border-[#D8D5CA]">
              <span className="font-semibold text-[#16221B]">
                {activeEval.workHoursCost.toFixed(1)}h work
              </span>
              <span className="text-[#B8C0A8]">·</span>
              <span className="font-semibold text-[#9E5D14]">
                +{activeEval.goalDelayDays}d goal
              </span>
              <span className="text-[#B8C0A8]">·</span>
              <span className="font-semibold text-[#B33A2A]">
                {formatINRCompact(activeEval.tenYearSipValueInr)} SIP
              </span>
            </div>

            {/* 2 Compact Slim Probability Bars */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#3F4F45]">Regret</span>
                  <span className="tabular-nums font-semibold text-[#16221B]">
                    {regretPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E9E6DD] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      regretPct >= 70
                        ? "bg-[#B33A2A]"
                        : regretPct >= 45
                          ? "bg-[#9E5D14]"
                          : "bg-[#3A5A40]"
                    }`}
                    style={{ width: `${Math.max(4, regretPct)}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#3F4F45]">FOMO</span>
                  <span className="tabular-nums font-semibold text-[#16221B]">
                    {fomoPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E9E6DD] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#284B45]"
                    style={{ width: `${Math.max(4, fomoPct)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Persona Reply + Play Voice */}
            <div className="rounded-[12px] bg-[#F4F2EC] border border-[#D8D5CA] p-3.5 space-y-3">
              <p className="text-[14.5px] leading-relaxed text-[#16221B]">
                {activeEval.personaResponseNative}
              </p>
              {activeEval.personaResponseEnglish &&
                activeEval.personaResponseEnglish.trim() !==
                  activeEval.personaResponseNative.trim() && (
                  <p className="text-[12.5px] leading-relaxed text-[#68756A]">
                    {activeEval.personaResponseEnglish}
                  </p>
                )}

              <audio
                ref={audioRef}
                preload="metadata"
                onTimeUpdate={(e) =>
                  setAudioCurrent(e.currentTarget.currentTime)
                }
                onLoadedMetadata={(e) =>
                  setAudioDuration(e.currentTarget.duration || 0)
                }
                onEnded={() => setIsPlaying(false)}
                onPause={() => setIsPlaying(false)}
                onPlay={() => setIsPlaying(true)}
                className="hidden"
              />

              {activeEval.audioDataUrl && (
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={toggleAudioPlayback}
                    className="min-h-[36px] px-3.5 rounded-full bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" strokeWidth={2} />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" strokeWidth={2} />
                        <span>Play Voice</span>
                      </>
                    )}
                  </button>

                  <div className="flex-1 h-1.5 rounded-full bg-[#D8D5CA] overflow-hidden">
                    <div
                      className="h-full bg-[#3A5A40] rounded-full transition-all"
                      style={{ width: `${audioProgressPct}%` }}
                    />
                  </div>

                  <span className="text-[11px] text-[#68756A] shrink-0">
                    Bulbul v4
                  </span>
                </div>
              )}
            </div>

            {/* 1 Clear Primary Button */}
            <button
              type="button"
              onClick={handleParkInCooldown}
              disabled={isAlreadyParked}
              className={`w-full min-h-[44px] rounded-[10px] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isAlreadyParked
                  ? "bg-[#EBF2EA] text-[#3A5A40] border border-[#C5D7C2] cursor-default"
                  : "bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC]"
              }`}
            >
              {isAlreadyParked ? (
                <>
                  <Check className="h-4 w-4" strokeWidth={2} />
                  <span>Held for 48h</span>
                </>
              ) : (
                <>
                  <Clock className="h-4 w-4 text-[#A3B18A]" strokeWidth={1.8} />
                  <span>Hold for 48h</span>
                </>
              )}
            </button>
          </section>
        )}

        {/* 4. Cooldown Vault — Tight Single-Row Items */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] uppercase tracking-[0.08em] font-semibold text-[#68756A]">
              Cooldown Vault
            </h2>
            <span className="text-[12px] tabular-nums text-[#68756A]">
              {sortedCooldowns.length}
            </span>
          </div>

          {sortedCooldowns.length === 0 ? (
            <div className="editorial-card px-4 py-6 text-center text-[13px] text-[#68756A]">
              No items in cooldown yet.
            </div>
          ) : (
            <ul className="editorial-card divide-y divide-[#D8D5CA]">
              {sortedCooldowns.map((item) => (
                <li
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[13.5px] font-medium text-[#16221B] truncate">
                      {item.itemName}
                    </span>
                    <span className="text-[13px] tabular-nums font-semibold text-[#3F4F45] shrink-0">
                      {formatINR(item.priceInr)}
                    </span>
                    {item.status === "cooling" && (
                      <span className="hidden sm:inline text-[11.5px] tabular-nums text-[#9E5D14] shrink-0">
                        {formatRemainingCooldown(item.unlocksAt, nowMs)}
                      </span>
                    )}
                  </div>

                  {item.status === "cooling" ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => resolveCooldown(item.id, "rescued")}
                        className="min-h-[32px] px-2.5 rounded-[7px] bg-[#3A5A40] hover:bg-[#344E41] text-[#F4F2EC] text-[12px] font-medium cursor-pointer"
                      >
                        Rescued
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveCooldown(item.id, "bought")}
                        className="min-h-[32px] px-2.5 rounded-[7px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] text-[#3F4F45] text-[12px] font-medium cursor-pointer"
                      >
                        Bought
                      </button>
                    </div>
                  ) : item.status === "rescued" ? (
                    <span className="px-2 py-0.5 rounded-[6px] bg-[#EBF2EA] border border-[#C5D7C2] text-[#3A5A40] text-[11.5px] font-semibold shrink-0">
                      Rescued
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-[6px] bg-[#E9E6DD] border border-[#D8D5CA] text-[#68756A] text-[11.5px] font-medium shrink-0">
                      Bought
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
