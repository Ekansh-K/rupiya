"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  History,
  IndianRupee,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Timer,
  TrendingUp,
  Volume2,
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

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatSpendCategory(raw: string): string {
  const normalized = raw.toLowerCase();
  if (normalized === "impulse") return "Pure Impulse";
  if (normalized === "planned") return "Planned Upgrade";
  if (normalized === "essential") return "Essential Need";
  return raw;
}

function getVerdictMeta(verdict: FirewallEvaluation["prism"]["verdict"]) {
  if (verdict === "hard_block") {
    return {
      label: "Hard Block",
      sublabel: "High regret & FOMO signal — strongly advise skipping",
      badgeClass: "bg-[#FDF2F0] text-[#C43B2B] border-[#F5D0CA]",
      barClass: "bg-[#C43B2B]",
      Icon: ShieldAlert,
    };
  }
  if (verdict === "approve") {
    return {
      label: "Safe to Buy",
      sublabel: "Aligned with your budget and low impulse risk",
      badgeClass: "bg-[#EEF8F4] text-[#0E7A5F] border-[#C4E7DB]",
      barClass: "bg-[#0E7A5F]",
      Icon: ShieldCheck,
    };
  }
  return {
    label: "48-Hour Cooldown",
    sublabel: "Park it for 48 hours before deciding — let urgency fade",
    badgeClass: "bg-[#FEF7EC] text-[#B5670E] border-[#F5DEC0]",
    barClass: "bg-[#B5670E]",
    Icon: Clock,
  };
}

function getPersonaName(id: FirewallPersonaId): string {
  return FIREWALL_PERSONAS.find((p) => p.id === id)?.name ?? "Firewall Advisor";
}

function getPersonaTag(id: FirewallPersonaId): string {
  return FIREWALL_PERSONAS.find((p) => p.id === id)?.hindiTag ?? "";
}

function getLanguageName(code: string): string {
  const found = SUPPORTED_LANGUAGES.find((l) => l.code === code);
  return found ? `${found.nativeName} (${found.name})` : code;
}

function formatRemainingCooldown(unlocksAtIso: string, nowMs: number | null): string {
  if (nowMs === null) return "48h lock active";
  const diffMs = new Date(unlocksAtIso).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return "Ready to decide";
  }
  const totalMinutes = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hours}h ${String(mins).padStart(2, "0")}m left`;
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
  const [loadingLabel, setLoadingLabel] = useState(
    "Scoring impulse risk with Sarvam Prism & 105B..."
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parkedEvalIds, setParkedEvalIds] = useState<Record<string, boolean>>(
    {}
  );

  // Collapsible financial reality editor
  const [editingReality, setEditingReality] = useState(false);
  const [draftIncome, setDraftIncome] = useState(
    String(profile.monthlyIncomeInr)
  );
  const [draftHours, setDraftHours] = useState(
    String(profile.monthlyWorkHours)
  );
  const [draftGoalName, setDraftGoalName] = useState(profile.savingsGoalName);
  const [draftGoalTarget, setDraftGoalTarget] = useState(
    String(profile.savingsGoalTargetInr)
  );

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
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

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

  // Clean up mic on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Sync Bulbul audio element whenever activeEval changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !activeEval?.audioDataUrl) return;
    audio.src = activeEval.audioDataUrl;
    audio.load();

    // Gently attempt autoplay only for freshly generated evaluations
    const ageMs = Date.now() - new Date(activeEval.createdAt).getTime();
    if (ageMs < 15000) {
      const playPromise = audio.play();
      if (playPromise) {
        playPromise
          .then(() => {
            setIsPlaying(true);
            setAutoplayBlocked(false);
          })
          .catch(() => {
            setIsPlaying(false);
            setAutoplayBlocked(true);
          });
      }
    }
  }, [activeEval]);

  const toggleAudioPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeEval?.audioDataUrl) return;
    if (audio.paused) {
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
        })
        .catch(() => {
          setIsPlaying(false);
        });
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [activeEval]);

  const replayAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeEval?.audioDataUrl) return;
    audio.currentTime = 0;
    audio
      .play()
      .then(() => {
        setIsPlaying(true);
        setAutoplayBlocked(false);
      })
      .catch(() => {
        setIsPlaying(false);
      });
  }, [activeEval]);

  const evaluateText = useCallback(
    async (
      textToCheck: string,
      personaOverride?: FirewallPersonaId,
      langOverride?: IndianLanguageCode
    ) => {
      const trimmed = textToCheck.trim();
      if (!trimmed) {
        setErrorMsg("Enter an item or price you are thinking of buying.");
        return;
      }

      const personaToUse = personaOverride ?? selectedPersona;
      const langToUse = langOverride ?? selectedLang;

      setLoading(true);
      setErrorMsg(null);
      setMicError(null);
      setLoadingLabel(
        "Evaluating impulse risk via Sarvam Prism, 105B & Bulbul v4 Flash..."
      );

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
        setAutoplayBlocked(false);
        setSelectedEval(data);
        addFirewallEvaluation(data);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Something went wrong while running Impulse Firewall."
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
      setLoadingLabel(
        "Transcribing via Saaras v4 & scoring with Sarvam Prism + Bulbul v4 Flash..."
      );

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
          throw new Error(data.error || "Voice evaluation failed.");
        }

        setQueryText(data.queryText);
        setIsPlaying(false);
        setAudioCurrent(0);
        setAudioDuration(0);
        setAutoplayBlocked(false);
        setSelectedEval(data);
        addFirewallEvaluation(data);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Failed to transcribe and evaluate your voice note."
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
      setMicError(
        "Microphone recording is not supported in this browser. Type your purchase below instead."
      );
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
      setMicError(
        "Microphone permission was denied. Allow mic access in browser settings or type your spend below."
      );
      setIsRecording(false);
    }
  }, [evaluateAudioBlob]);

  const handlePresetClick = useCallback(
    (preset: (typeof DEMO_FIREWALL_PRESETS)[number]) => {
      setSelectedPersona(preset.persona);
      setLangOverride(preset.language);
      setQueryText(preset.text);
      void evaluateText(preset.text, preset.persona, preset.language);
    },
    [evaluateText]
  );

  const handleToggleEditReality = () => {
    if (!editingReality) {
      setDraftIncome(String(profile.monthlyIncomeInr));
      setDraftHours(String(profile.monthlyWorkHours));
      setDraftGoalName(profile.savingsGoalName);
      setDraftGoalTarget(String(profile.savingsGoalTargetInr));
    }
    setEditingReality((prev) => !prev);
  };

  const handleSaveReality = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedIncome = Math.max(10000, Number(draftIncome) || 75000);
    const parsedHours = Math.max(40, Math.min(350, Number(draftHours) || 176));
    const parsedTarget = Math.max(5000, Number(draftGoalTarget) || 200000);
    updateProfile({
      monthlyIncomeInr: Math.round(parsedIncome),
      monthlyWorkHours: Math.round(parsedHours),
      savingsGoalName: draftGoalName.trim() || "Emergency Fund",
      savingsGoalTargetInr: Math.round(parsedTarget),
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

  const coolingItems = useMemo(
    () => cooldowns.filter((c) => c.status === "cooling"),
    [cooldowns]
  );

  const historyItems = useMemo(
    () => cooldowns.filter((c) => c.status !== "cooling"),
    [cooldowns]
  );

  const totalRescuedFromVault = useMemo(
    () =>
      cooldowns.reduce(
        (sum, item) => (item.status === "rescued" ? sum + item.priceInr : sum),
        0
      ),
    [cooldowns]
  );

  const totalCoolingValue = useMemo(
    () => coolingItems.reduce((sum, item) => sum + item.priceInr, 0),
    [coolingItems]
  );

  const hourlyRate = Math.round(
    profile.monthlyIncomeInr / Math.max(40, profile.monthlyWorkHours)
  );

  const verdictMeta = activeEval
    ? getVerdictMeta(activeEval.prism.verdict)
    : null;

  const isAlreadyParked = activeEval ? Boolean(parkedEvalIds[activeEval.id]) : false;

  const audioProgressPct =
    audioDuration > 0
      ? Math.min(100, Math.round((audioCurrent / audioDuration) * 100))
      : 0;

  return (
    <AppShell
      title="Impulse Firewall"
      subtitle="Debate any non-essential spend in 10 languages before you hit Pay"
    >
      <div className="space-y-6">
        {/* 1. Persona Selector Row */}
        <section aria-label="Choose Firewall Persona">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
              1. Choose Your Accountability Persona
            </h2>
            <span className="text-[11.5px] text-[#8A867D]">
              Voiced live by Bulbul v4 Flash
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {FIREWALL_PERSONAS.map((persona) => {
              const active = selectedPersona === persona.id;
              return (
                <button
                  key={persona.id}
                  type="button"
                  onClick={() => setSelectedPersona(persona.id)}
                  className={`text-left rounded-[12px] bg-white p-4 transition-all cursor-pointer border ${
                    active
                      ? "border-[#141413] ring-1 ring-[#141413] shadow-[0_2px_8px_rgba(20,20,19,0.05)]"
                      : "border-[#E6E3DC] hover:border-[#D3CFC5]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#141413]">
                          {persona.name}
                        </span>
                        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC]">
                          {persona.hindiTag}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#56534D] mt-1 leading-snug">
                        {persona.role}
                      </p>
                    </div>
                    <span
                      className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                        active
                          ? "bg-[#141413] border-[#141413] text-white"
                          : "border-[#D3CFC5] bg-white"
                      }`}
                    >
                      {active && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                    </span>
                  </div>
                  <p className="mt-2.5 pt-2.5 border-t border-[#E6E3DC] text-[12px] text-[#8A867D] italic leading-relaxed line-clamp-2">
                    &ldquo;{persona.sampleQuote}&rdquo;
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Collapsible "My Financial Reality" Bar */}
        <section
          aria-label="My Financial Reality"
          className="editorial-card overflow-hidden"
        >
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[#FAF9F6]/60">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
              <span className="text-[10.5px] uppercase tracking-[0.08em] font-semibold text-[#8A867D]">
                My Financial Reality
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[#8A867D]">Income:</span>
                <span className="font-mono tabular-nums font-semibold text-[#141413]">
                  {formatINR(profile.monthlyIncomeInr)}/mo
                </span>
                <span className="text-[11.5px] font-mono tabular-nums text-[#8A867D]">
                  ({formatINR(hourlyRate)}/hr)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[#8A867D]">Goal:</span>
                <span className="font-medium text-[#141413]">
                  {profile.savingsGoalName}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[#8A867D]">Active Leaks:</span>
                <span className="font-mono tabular-nums font-semibold text-[#C43B2B]">
                  {formatINR(totalMonthlyLeaksInr)}/mo
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleEditReality}
              className="h-8 px-2.5 rounded-[7px] bg-white border border-[#E6E3DC] hover:border-[#D3CFC5] text-[12.5px] font-medium text-[#141413] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {editingReality ? (
                <>
                  <X className="h-3.5 w-3.5 text-[#56534D]" strokeWidth={1.5} />
                  <span>Close</span>
                </>
              ) : (
                <>
                  <Edit3 className="h-3.5 w-3.5 text-[#56534D]" strokeWidth={1.5} />
                  <span>Edit</span>
                </>
              )}
            </button>
          </div>

          {editingReality && (
            <form
              onSubmit={handleSaveReality}
              className="p-4 border-t border-[#E6E3DC] bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] uppercase tracking-[0.06em] font-medium text-[#8A867D] mb-1">
                  Monthly Income (₹)
                </label>
                <input
                  type="number"
                  min={10000}
                  step={1000}
                  value={draftIncome}
                  onChange={(e) => setDraftIncome(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E6E3DC] focus:border-[#141413] focus:outline-none text-[13.5px] font-mono tabular-nums bg-[#FAF9F6]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.06em] font-medium text-[#8A867D] mb-1">
                  Work Hours / Mo
                </label>
                <input
                  type="number"
                  min={40}
                  max={350}
                  value={draftHours}
                  onChange={(e) => setDraftHours(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E6E3DC] focus:border-[#141413] focus:outline-none text-[13.5px] font-mono tabular-nums bg-[#FAF9F6]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.06em] font-medium text-[#8A867D] mb-1">
                  Savings Goal Name
                </label>
                <input
                  type="text"
                  value={draftGoalName}
                  onChange={(e) => setDraftGoalName(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E6E3DC] focus:border-[#141413] focus:outline-none text-[13.5px] bg-[#FAF9F6]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.06em] font-medium text-[#8A867D] mb-1">
                  Goal Target (₹)
                </label>
                <input
                  type="number"
                  min={5000}
                  step={5000}
                  value={draftGoalTarget}
                  onChange={(e) => setDraftGoalTarget(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E6E3DC] focus:border-[#141413] focus:outline-none text-[13.5px] font-mono tabular-nums bg-[#FAF9F6]"
                />
              </div>

              <button
                type="submit"
                className="h-9 px-4 rounded-[8px] bg-[#141413] hover:bg-[#2A2927] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Save Reality</span>
              </button>
            </form>
          )}
        </section>

        {/* 3. Voice & Text Debate Panel */}
        <section className="editorial-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#141413]">
                Pitch Your Purchase Before Paying
              </h2>
              <p className="text-[12.5px] text-[#56534D] mt-0.5">
                Speak naturally in any Indian language (Saaras v4) or type what
                you&apos;re tempted to buy.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="firewall-reply-lang"
                className="text-[11px] uppercase tracking-[0.06em] font-medium text-[#8A867D]"
              >
                Reply Language
              </label>
              <select
                id="firewall-reply-lang"
                value={selectedLang}
                onChange={(e) =>
                  setLangOverride(e.target.value as IndianLanguageCode)
                }
                className="h-8 px-2.5 rounded-[7px] bg-[#FAF9F6] border border-[#E6E3DC] hover:border-[#D3CFC5] text-[12.5px] font-medium text-[#141413] focus:outline-none focus:border-[#141413]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeName} · {lang.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            {/* Tap-to-Speak Mic Button */}
            <div className="lg:col-span-4 flex flex-col">
              <button
                type="button"
                disabled={loading}
                onClick={isRecording ? stopRecording : () => void startRecording()}
                className={`flex-1 min-h-[96px] rounded-[10px] border px-4 py-3.5 flex items-center gap-3.5 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isRecording
                    ? "bg-[#FDF2F0] border-[#C43B2B] text-[#C43B2B]"
                    : "bg-[#FAF9F6] border-[#E6E3DC] hover:border-[#141413] text-[#141413]"
                }`}
              >
                <span
                  className={`h-11 w-11 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    isRecording
                      ? "bg-[#C43B2B] text-white"
                      : "bg-[#141413] text-white"
                  }`}
                >
                  {isRecording ? (
                    <Square className="h-4 w-4 fill-current" strokeWidth={1.5} />
                  ) : (
                    <Mic className="h-5 w-5" strokeWidth={1.5} />
                  )}
                </span>

                <div className="text-left min-w-0">
                  <div className="flex items-center gap-2">
                    {isRecording && (
                      <span className="h-2 w-2 rounded-full bg-[#C43B2B] animate-pulse shrink-0" />
                    )}
                    <span className="text-[13.5px] font-semibold leading-tight">
                      {isRecording ? "Tap to Stop & Audit" : "Tap to Speak"}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#56534D] mt-1 leading-snug">
                    {isRecording ? (
                      <span className="font-mono tabular-nums font-medium text-[#C43B2B]">
                        Recording {formatSeconds(recordSeconds)} · Saaras v4
                      </span>
                    ) : (
                      "Live STT in Hindi, Tamil, Telugu, Marathi & more"
                    )}
                  </p>
                </div>
              </button>
            </div>

            {/* Text Input + Check Spend */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void evaluateText(queryText);
              }}
              className="lg:col-span-8 flex flex-col justify-between gap-2.5 rounded-[10px] bg-[#FAF9F6] border border-[#E6E3DC] p-3"
            >
              <textarea
                rows={2}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void evaluateText(queryText);
                  }
                }}
                placeholder='e.g. "Myntra pe ₹7,499 Nike sneakers 50% off flash sale mein mil rahe hain, le loon kya?"'
                className="w-full resize-none bg-transparent text-[13.5px] text-[#141413] placeholder:text-[#8A867D] focus:outline-none leading-relaxed"
              />
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6E3DC]">
                <span className="text-[11.5px] text-[#8A867D]">
                  Persona:{" "}
                  <strong className="font-medium text-[#56534D]">
                    {getPersonaName(selectedPersona)}
                  </strong>
                </span>
                <button
                  type="submit"
                  disabled={loading || !queryText.trim()}
                  className="h-9 px-4 rounded-[8px] bg-[#141413] hover:bg-[#2A2927] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        strokeWidth={1.75}
                      />
                      <span>Checking...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Check Spend</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Inline Mic or API Errors */}
          {micError && (
            <div className="rounded-[8px] bg-[#FEF7EC] border border-[#F5DEC0] px-3.5 py-2.5 text-[12.5px] text-[#B5670E] flex items-start gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5"
                strokeWidth={1.5}
              />
              <span>{micError}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-[8px] bg-[#FDF2F0] border border-[#F5D0CA] px-3.5 py-2.5 text-[12.5px] text-[#C43B2B] flex items-start gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5"
                strokeWidth={1.5}
              />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 5 One-Click Multilingual Presets */}
          <div className="pt-2 border-t border-[#E6E3DC]">
            <div className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D] mb-2">
              One-Click Multilingual Test Scenarios
            </div>
            <div className="flex flex-wrap gap-2">
              {DEMO_FIREWALL_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handlePresetClick(preset)}
                  className="px-3 py-1.5 rounded-[8px] bg-white border border-[#E6E3DC] hover:border-[#141413] hover:bg-[#FAF9F6] text-[12.5px] text-[#141413] transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles
                    className="h-3.5 w-3.5 text-[#2E3A8C] shrink-0"
                    strokeWidth={1.5}
                  />
                  <span className="font-medium">{preset.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Live Evaluation Result Card */}
        {loading && (
          <section className="editorial-card p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-10 w-10 rounded-[10px] bg-[#F0F2FB] border border-[#D4DBF5] flex items-center justify-center shrink-0">
                <Loader2
                  className="h-5 w-5 text-[#2E3A8C] animate-spin"
                  strokeWidth={1.75}
                />
              </div>
              <div>
                <div className="text-[14px] font-semibold text-[#141413]">
                  Running Live Impulse Audit
                </div>
                <p className="text-[12.5px] text-[#56534D] mt-0.5">
                  {loadingLabel}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-[5px] bg-[#F0F2FB] text-[#2E3A8C] border border-[#D4DBF5] font-mono text-[11px]">
                Sarvam Prism
              </span>
              <span className="px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC] font-mono text-[11px]">
                Sarvam 105B
              </span>
              <span className="px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC] font-mono text-[11px]">
                Bulbul v4 Flash
              </span>
            </div>
          </section>
        )}

        {activeEval && verdictMeta && !loading && (
          <section
            aria-label="Live Impulse Firewall Evaluation"
            className="editorial-card overflow-hidden"
          >
            {/* Verdict Header */}
            <div className="p-4 sm:p-5 border-b border-[#E6E3DC] flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 bg-[#FAF9F6]/60">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border text-[12px] font-semibold ${verdictMeta.badgeClass}`}
                  >
                    <verdictMeta.Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{verdictMeta.label}</span>
                  </span>
                  <span className="text-[12px] text-[#8A867D]">
                    {verdictMeta.sublabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="text-[18px] sm:text-[20px] font-semibold tracking-[-0.02em] text-[#141413]">
                    {activeEval.itemName}
                  </h3>
                  <span className="font-mono tabular-nums text-[18px] font-semibold text-[#141413]">
                    {formatINR(activeEval.estimatedPriceInr)}
                  </span>
                </div>
              </div>

              {/* Sarvam Product Pills */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {activeEval.productsUsed.includes("Saaras v4") && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC] font-mono text-[11px]">
                    Saaras v4
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-[5px] bg-[#F0F2FB] text-[#2E3A8C] border border-[#D4DBF5] font-mono tabular-nums text-[11px] font-medium">
                  Prism {activeEval.prism.latencyMs}ms
                </span>
                {activeEval.productsUsed.includes("Sarvam 105B") && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC] font-mono text-[11px]">
                    105B
                  </span>
                )}
                {activeEval.productsUsed.includes("Mayura") && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC] font-mono text-[11px]">
                    Mayura
                  </span>
                )}
                {activeEval.productsUsed.includes("Bulbul v4 Flash") && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC] font-mono text-[11px]">
                    Bulbul v4 Flash
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-5">
              {/* 3 Reality Translation Tiles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-[10px] bg-[#FAF9F6] border border-[#E6E3DC] p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.06em] font-medium text-[#8A867D]">
                    <span>Work Hours Cost</span>
                    <Timer className="h-3.5 w-3.5 text-[#8A867D]" strokeWidth={1.5} />
                  </div>
                  <div className="mt-1.5 font-mono tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[#141413]">
                    {activeEval.workHoursCost.toFixed(1)} hrs
                  </div>
                  <div className="text-[11.5px] text-[#8A867D] mt-0.5">
                    At {formatINR(hourlyRate)}/hr take-home rate
                  </div>
                </div>

                <div className="rounded-[10px] bg-[#FAF9F6] border border-[#E6E3DC] p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.06em] font-medium text-[#8A867D]">
                    <span>Savings Goal Delay</span>
                    <Clock className="h-3.5 w-3.5 text-[#B5670E]" strokeWidth={1.5} />
                  </div>
                  <div className="mt-1.5 font-mono tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[#B5670E]">
                    +{activeEval.goalDelayDays} days
                  </div>
                  <div className="text-[11.5px] text-[#8A867D] mt-0.5 truncate">
                    Pushes back {profile.savingsGoalName}
                  </div>
                </div>

                <div className="rounded-[10px] bg-[#FAF9F6] border border-[#E6E3DC] p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.06em] font-medium text-[#8A867D]">
                    <span>10-Yr SIP Opportunity Cost</span>
                    <TrendingUp
                      className="h-3.5 w-3.5 text-[#C43B2B]"
                      strokeWidth={1.5}
                    />
                  </div>
                  <div className="mt-1.5 font-mono tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[#C43B2B]">
                    {formatINR(activeEval.tenYearSipValueInr)}
                  </div>
                  <div className="text-[11.5px] text-[#8A867D] mt-0.5">
                    Compounded @ 12% Nifty 50 CAGR
                  </div>
                </div>
              </div>

              {/* Calibrated Sarvam Prism Probability Gauges + Persona Talkback */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left: Prism Probability Gauges */}
                <div className="lg:col-span-5 rounded-[10px] bg-[#F0F2FB]/65 border border-[#D4DBF5] p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-[0.08em] font-semibold text-[#2E3A8C]">
                      Sarvam Prism Calibrated Scores
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#2E3A8C]">
                      {activeEval.prism.latencyMs}ms
                    </span>
                  </div>

                  {/* Regret Probability */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-[#141413] font-medium">
                        14-Day Regret Probability
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#141413]">
                        {Math.round(activeEval.prism.regretProbability * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white border border-[#D4DBF5] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          activeEval.prism.regretProbability >= 0.7
                            ? "bg-[#C43B2B]"
                            : activeEval.prism.regretProbability >= 0.45
                              ? "bg-[#B5670E]"
                              : "bg-[#2E3A8C]"
                        }`}
                        style={{
                          width: `${Math.max(4, Math.round(activeEval.prism.regretProbability * 100))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* FOMO Manipulation */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-[#141413] font-medium">
                        Sale / FOMO Manipulation
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#141413]">
                        {Math.round(activeEval.prism.fomoProbability * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white border border-[#D4DBF5] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#2E3A8C] transition-all"
                        style={{
                          width: `${Math.max(4, Math.round(activeEval.prism.fomoProbability * 100))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Spend Category */}
                  <div className="pt-2 border-t border-[#D4DBF5] flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="text-[#56534D]">Spend Category</span>
                    <span className="px-2 py-0.5 rounded-[6px] bg-white border border-[#D4DBF5] text-[#2E3A8C] font-semibold text-[12px]">
                      {formatSpendCategory(activeEval.prism.spendCategory)}
                    </span>
                  </div>
                </div>

                {/* Right: Persona Voice Talkback Card */}
                <div className="lg:col-span-7 rounded-[10px] bg-white border border-[#E6E3DC] p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Volume2
                          className="h-4 w-4 text-[#141413]"
                          strokeWidth={1.5}
                        />
                        <span className="text-[13px] font-semibold text-[#141413]">
                          {getPersonaName(activeEval.persona)}
                        </span>
                        <span className="text-[11px] px-1.5 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC]">
                          {getPersonaTag(activeEval.persona)}
                        </span>
                      </div>
                      <span className="text-[11.5px] text-[#8A867D]">
                        {getLanguageName(activeEval.detectedLanguage)}
                      </span>
                    </div>

                    <p className="text-[15px] sm:text-[15.5px] leading-[1.6] text-[#141413] font-medium">
                      &ldquo;{activeEval.personaResponseNative}&rdquo;
                    </p>

                    {activeEval.personaResponseEnglish &&
                      activeEval.personaResponseEnglish.trim() !==
                        activeEval.personaResponseNative.trim() && (
                        <p className="text-[12.5px] leading-relaxed text-[#56534D] pt-2 border-t border-[#E6E3DC]">
                          {activeEval.personaResponseEnglish}
                        </p>
                      )}
                  </div>

                  {/* Bulbul v4 Flash Audio Player */}
                  <div className="rounded-[9px] bg-[#F3F1EC] border border-[#E6E3DC] px-3 py-2.5">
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

                    {activeEval.audioDataUrl ? (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={toggleAudioPlayback}
                          aria-label={isPlaying ? "Pause voice response" : "Play voice response"}
                          className="h-9 w-9 rounded-full bg-[#141413] hover:bg-[#2A2927] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          {isPlaying ? (
                            <Pause className="h-4 w-4" strokeWidth={1.75} />
                          ) : (
                            <Play
                              className="h-4 w-4 translate-x-[1px]"
                              strokeWidth={1.75}
                            />
                          )}
                        </button>

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11.5px]">
                            <span className="font-medium text-[#141413] truncate">
                              {isPlaying
                                ? "Speaking via Bulbul v4 Flash..."
                                : autoplayBlocked
                                  ? "Tap Play to hear Bulbul v4 Flash voice"
                                  : "Bulbul v4 Flash Voice Talkback"}
                            </span>
                            <span className="font-mono tabular-nums text-[#56534D] shrink-0">
                              {formatSeconds(audioCurrent)} /{" "}
                              {audioDuration > 0
                                ? formatSeconds(audioDuration)
                                : "--:--"}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#E6E3DC] overflow-hidden">
                            <div
                              className="h-full bg-[#141413] rounded-full transition-all"
                              style={{ width: `${audioProgressPct}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={replayAudio}
                          aria-label="Replay audio"
                          className="h-8 w-8 rounded-[7px] bg-white border border-[#E6E3DC] hover:border-[#D3CFC5] text-[#56534D] hover:text-[#141413] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    ) : (
                      <div className="text-[12px] text-[#8A867D] flex items-center gap-2">
                        <Volume2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>
                          Text evaluation ready (audio synthesis unavailable for
                          this response).
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Primary CTA Row */}
              <div className="pt-3 border-t border-[#E6E3DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[12.5px] text-[#56534D]">
                  Query audited:{" "}
                  <span className="text-[#141413]">
                    &ldquo;{activeEval.queryText}&rdquo;
                  </span>
                </p>

                <button
                  type="button"
                  onClick={handleParkInCooldown}
                  disabled={isAlreadyParked}
                  className={`h-10 px-4 rounded-[8px] text-[13.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer ${
                    isAlreadyParked
                      ? "bg-[#EEF8F4] text-[#0E7A5F] border border-[#C4E7DB] cursor-default"
                      : "bg-[#141413] hover:bg-[#2A2927] text-white"
                  }`}
                >
                  {isAlreadyParked ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                      <span>Parked in 48-Hour Cooldown Vault</span>
                    </>
                  ) : (
                    <>
                      <Clock className="h-4 w-4" strokeWidth={1.5} />
                      <span>
                        Park in 48-Hour Cooldown Vault (
                        {formatINR(activeEval.estimatedPriceInr)})
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Recent Evaluations Strip */}
            {firewallHistory.length > 1 && (
              <div className="px-4 sm:px-5 py-3 bg-[#FAF9F6] border-t border-[#E6E3DC] flex items-center gap-2 overflow-x-auto">
                <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.06em] font-medium text-[#8A867D] shrink-0 mr-1">
                  <History className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Recent:
                </span>
                {firewallHistory.slice(0, 6).map((item) => {
                  const selected = item.id === activeEval.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setAudioCurrent(0);
                        setAudioDuration(0);
                        setAutoplayBlocked(false);
                        setSelectedEval(item);
                      }}
                      className={`px-2.5 py-1 rounded-[7px] text-[12px] border shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        selected
                          ? "bg-white border-[#141413] text-[#141413] font-medium"
                          : "bg-white border-[#E6E3DC] text-[#56534D] hover:border-[#D3CFC5]"
                      }`}
                    >
                      <span className="max-w-[140px] truncate">
                        {item.itemName}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#8A867D]">
                        {formatINRCompact(item.estimatedPriceInr)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 5. 48-Hour Cooldown Vault Section */}
        <section aria-label="48-Hour Cooldown Vault" className="space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141413]">
                48-Hour Cooldown Vault
              </h2>
              <p className="text-[12.5px] text-[#56534D] mt-0.5">
                Park impulsive buys for 48 hours. Skip them when the urge fades
                to add straight to your rescued cash ledger.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-[7px] bg-[#FEF7EC] border border-[#F5DEC0] text-[#B5670E] text-[12px] font-medium font-mono tabular-nums">
                Cooling: {formatINR(totalCoolingValue)} ({coolingItems.length})
              </span>
              <span className="px-2.5 py-1 rounded-[7px] bg-[#EEF8F4] border border-[#C4E7DB] text-[#0E7A5F] text-[12px] font-semibold font-mono tabular-nums">
                Vault Rescued: {formatINR(totalRescuedFromVault)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Cooling Now */}
            <div className="lg:col-span-7 editorial-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E6E3DC] pb-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#B5670E]" strokeWidth={1.5} />
                  <h3 className="text-[13.5px] font-semibold text-[#141413]">
                    Cooling Now
                  </h3>
                </div>
                <span className="font-mono tabular-nums text-[12px] text-[#8A867D]">
                  {coolingItems.length} item{coolingItems.length === 1 ? "" : "s"}
                </span>
              </div>

              {coolingItems.length === 0 ? (
                <div className="py-8 text-center text-[13px] text-[#8A867D]">
                  No urges cooling right now. Test a purchase above and park it
                  here to beat flash-sale FOMO.
                </div>
              ) : (
                <ul className="divide-y divide-[#E6E3DC]">
                  {coolingItems.map((item) => (
                    <li
                      key={item.id}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[14px] font-medium text-[#141413]">
                            {item.itemName}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#8A867D]">
                          <span className="font-mono tabular-nums font-semibold text-[#141413]">
                            {formatINR(item.priceInr)}
                          </span>
                          <span>·</span>
                          <span>{getPersonaName(item.personaUsed)}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums text-[#2E3A8C]">
                            Regret {Math.round(item.regretProbability * 100)}%
                          </span>
                          <span>·</span>
                          <span className="font-mono tabular-nums text-[#B5670E]">
                            {formatRemainingCooldown(item.unlocksAt, nowMs)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => resolveCooldown(item.id, "rescued")}
                          className="h-8 px-3 rounded-[7px] bg-[#0E7A5F] hover:bg-[#0B664F] text-white text-[12px] font-medium font-mono tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                          <span>
                            Didn&apos;t Buy — Rescue +{formatINR(item.priceInr)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveCooldown(item.id, "bought")}
                          className="h-8 px-2.5 rounded-[7px] bg-white border border-[#E6E3DC] hover:border-[#D3CFC5] text-[#56534D] hover:text-[#141413] text-[12px] font-medium transition-colors cursor-pointer"
                        >
                          Bought
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Rescued History */}
            <div className="lg:col-span-5 editorial-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E6E3DC] pb-2.5">
                <div className="flex items-center gap-2">
                  <IndianRupee
                    className="h-4 w-4 text-[#0E7A5F]"
                    strokeWidth={1.5}
                  />
                  <h3 className="text-[13.5px] font-semibold text-[#141413]">
                    Rescued History
                  </h3>
                </div>
                <span className="font-mono tabular-nums text-[12.5px] font-semibold text-[#0E7A5F]">
                  +{formatINR(totalRescuedFromVault)}
                </span>
              </div>

              {historyItems.length === 0 ? (
                <div className="py-8 text-center text-[13px] text-[#8A867D]">
                  Skipped purchases will appear here as verified cash saved.
                </div>
              ) : (
                <ul className="divide-y divide-[#E6E3DC]">
                  {historyItems.map((item) => {
                    const rescued = item.status === "rescued";
                    return (
                      <li
                        key={item.id}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-[#141413] truncate">
                            {item.itemName}
                          </div>
                          <div className="text-[11.5px] text-[#8A867D] mt-0.5">
                            {getPersonaName(item.personaUsed)} · Regret{" "}
                            <span className="font-mono tabular-nums">
                              {Math.round(item.regretProbability * 100)}%
                            </span>
                          </div>
                        </div>

                        {rescued ? (
                          <span className="px-2 py-0.5 rounded-[6px] bg-[#EEF8F4] border border-[#C4E7DB] text-[#0E7A5F] font-mono tabular-nums text-[12px] font-semibold shrink-0">
                            +{formatINR(item.priceInr)}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-[6px] bg-[#F3F1EC] border border-[#E6E3DC] text-[#8A867D] font-mono tabular-nums text-[12px] shrink-0">
                            Bought · {formatINR(item.priceInr)}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
