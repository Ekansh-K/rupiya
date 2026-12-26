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
      badgeClass: "bg-[#FBF0EE] text-[#B33A2A] border-[#EFCBC5]",
      barClass: "bg-[#B33A2A]",
      Icon: ShieldAlert,
    };
  }
  if (verdict === "approve") {
    return {
      label: "Safe to Buy",
      sublabel: "Aligned with your budget and low impulse risk",
      badgeClass: "bg-[#EBF2EA] text-[#3A5A40] border-[#C5D7C2]",
      barClass: "bg-[#3A5A40]",
      Icon: ShieldCheck,
    };
  }
  return {
    label: "48-Hour Cooldown",
    sublabel: "Park it for 48 hours before deciding — let urgency fade",
    badgeClass: "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]",
    barClass: "bg-[#9E5D14]",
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
      langParam?: IndianLanguageCode
    ) => {
      const trimmed = textToCheck.trim();
      if (!trimmed) {
        setErrorMsg("Enter an item or price you are thinking of buying.");
        return;
      }

      const personaToUse = personaOverride ?? selectedPersona;
      const langToUse = langParam ?? selectedLang;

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
      subtitle="Debate any non-essential spend in 11 Indian languages before you hit Pay"
    >
      <div className="space-y-6">
        {/* 1. Persona Selector Row — Clean Mobile Tap Cards */}
        <section aria-label="Choose Firewall Persona">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <h2 className="text-[11px] uppercase tracking-[0.09em] font-semibold text-[#68756A]">
              1. Choose Your Accountability Persona
            </h2>
            <span className="text-[11.5px] text-[#68756A]">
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
                  className={`text-left min-h-[56px] rounded-[14px] bg-[#FDFCF9] p-4 transition-all cursor-pointer border min-w-0 ${
                    active
                      ? "border-[#16221B] ring-1 ring-[#344E41] shadow-[0_2px_10px_rgba(22,34,27,0.08)]"
                      : "border-[#D8D5CA] hover:border-[#B8C0A8]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#16221B]">
                          {persona.name}
                        </span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-[6px] border whitespace-nowrap ${
                            active
                              ? "bg-[#EBF2EA] text-[#3A5A40] border-[#C5D7C2]"
                              : "bg-[#E9E6DD] text-[#3F4F45] border-[#D8D5CA]"
                          }`}
                        >
                          {persona.hindiTag}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#3F4F45] mt-1 leading-snug">
                        {persona.role}
                      </p>
                    </div>
                    <span
                      className={`h-5 w-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                        active
                          ? "bg-[#3A5A40] border-[#3A5A40] text-[#F4F2EC]"
                          : "border-[#B8C0A8] bg-[#FDFCF9]"
                      }`}
                    >
                      {active && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                  </div>
                  <p className="mt-2.5 pt-2.5 border-t border-[#D8D5CA] text-[12px] text-[#68756A] italic leading-relaxed line-clamp-2">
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
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[#F4F2EC]/70">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
              <span className="text-[10.5px] uppercase tracking-[0.09em] font-semibold text-[#68756A]">
                My Financial Reality
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[#68756A]">Income:</span>
                <span className="font-mono tabular-nums font-semibold text-[#16221B]">
                  {formatINR(profile.monthlyIncomeInr)}/mo
                </span>
                <span className="text-[11.5px] font-mono tabular-nums text-[#68756A]">
                  ({formatINR(hourlyRate)}/hr)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[#68756A]">Goal:</span>
                <span className="font-medium text-[#16221B]">
                  {profile.savingsGoalName}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[#68756A]">Active Leaks:</span>
                <span className="font-mono tabular-nums font-semibold text-[#B33A2A]">
                  {formatINR(totalMonthlyLeaksInr)}/mo
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleEditReality}
              className="min-h-[38px] sm:min-h-[32px] px-3 rounded-[8px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] text-[12.5px] font-medium text-[#16221B] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {editingReality ? (
                <>
                  <X className="h-3.5 w-3.5 text-[#3F4F45]" strokeWidth={1.6} />
                  <span>Close</span>
                </>
              ) : (
                <>
                  <Edit3 className="h-3.5 w-3.5 text-[#3F4F45]" strokeWidth={1.6} />
                  <span>Edit</span>
                </>
              )}
            </button>
          </div>

          {editingReality && (
            <form
              onSubmit={handleSaveReality}
              className="p-4 border-t border-[#D8D5CA] bg-[#FDFCF9] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] uppercase tracking-[0.06em] font-semibold text-[#68756A] mb-1">
                  Monthly Income (₹)
                </label>
                <input
                  type="number"
                  min={10000}
                  step={1000}
                  value={draftIncome}
                  onChange={(e) => setDraftIncome(e.target.value)}
                  className="w-full h-10 sm:h-9 px-3 rounded-[8px] border border-[#D8D5CA] focus:border-[#344E41] focus:outline-none text-[13.5px] font-mono tabular-nums bg-[#F4F2EC] text-[#16221B]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.06em] font-semibold text-[#68756A] mb-1">
                  Work Hours / Mo
                </label>
                <input
                  type="number"
                  min={40}
                  max={350}
                  value={draftHours}
                  onChange={(e) => setDraftHours(e.target.value)}
                  className="w-full h-10 sm:h-9 px-3 rounded-[8px] border border-[#D8D5CA] focus:border-[#344E41] focus:outline-none text-[13.5px] font-mono tabular-nums bg-[#F4F2EC] text-[#16221B]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.06em] font-semibold text-[#68756A] mb-1">
                  Savings Goal Name
                </label>
                <input
                  type="text"
                  value={draftGoalName}
                  onChange={(e) => setDraftGoalName(e.target.value)}
                  className="w-full h-10 sm:h-9 px-3 rounded-[8px] border border-[#D8D5CA] focus:border-[#344E41] focus:outline-none text-[13.5px] bg-[#F4F2EC] text-[#16221B]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.06em] font-semibold text-[#68756A] mb-1">
                  Goal Target (₹)
                </label>
                <input
                  type="number"
                  min={5000}
                  step={5000}
                  value={draftGoalTarget}
                  onChange={(e) => setDraftGoalTarget(e.target.value)}
                  className="w-full h-10 sm:h-9 px-3 rounded-[8px] border border-[#D8D5CA] focus:border-[#344E41] focus:outline-none text-[13.5px] font-mono tabular-nums bg-[#F4F2EC] text-[#16221B]"
                />
              </div>

              <button
                type="submit"
                className="min-h-[42px] sm:min-h-[36px] px-4 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Check className="h-3.5 w-3.5 text-[#A3B18A]" strokeWidth={2} />
                <span>Save Reality</span>
              </button>
            </form>
          )}
        </section>

        {/* 3. Voice & Text Debate Panel */}
        <section className="editorial-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[19px] sm:text-[20px] font-semibold tracking-[-0.02em] text-[#16221B]">
                Pitch Your Purchase Before Paying
              </h2>
              <p className="text-[12.5px] text-[#3F4F45] mt-0.5">
                Speak naturally in any Indian language (Saaras v4) or type what
                you&apos;re tempted to buy.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="firewall-reply-lang"
                className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[#68756A] shrink-0"
              >
                Reply In
              </label>
              <select
                id="firewall-reply-lang"
                value={selectedLang}
                onChange={(e) =>
                  setLangOverride(e.target.value as IndianLanguageCode)
                }
                className="flex-1 sm:flex-none min-h-[40px] sm:min-h-[34px] px-2.5 rounded-[8px] bg-[#F4F2EC] border border-[#D8D5CA] hover:border-[#B8C0A8] text-[12.5px] font-medium text-[#16221B] focus:outline-none focus:border-[#344E41]"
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
            {/* Native-Mobile Forest Dark Voice Orb Panel */}
            <div className="lg:col-span-5 flex flex-col">
              <button
                type="button"
                disabled={loading}
                onClick={isRecording ? stopRecording : () => void startRecording()}
                className={`forest-dark-card flex-1 min-h-[116px] px-4 py-4 flex items-center gap-4 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed text-left ${
                  isRecording
                    ? "!border-[#B33A2A] ring-2 ring-[#B33A2A]/35"
                    : "hover:border-[#588157]"
                }`}
              >
                {/* Tactile 56px Voice Orb */}
                <span
                  className={`h-14 w-14 rounded-full flex items-center justify-center shrink-0 transition-all shadow-md ${
                    isRecording
                      ? "bg-[#B33A2A] text-[#F4F2EC] ring-4 ring-[#B33A2A]/35 animate-pulse"
                      : "bg-gradient-to-br from-[#588157] to-[#3A5A40] text-[#F4F2EC] ring-4 ring-[#A3B18A]/25"
                  }`}
                >
                  {isRecording ? (
                    <Square className="h-5 w-5 fill-current" strokeWidth={1.75} />
                  ) : (
                    <Mic className="h-6 w-6" strokeWidth={1.75} />
                  )}
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {isRecording && (
                      <span className="h-2.5 w-2.5 rounded-full bg-[#EFCBC5] animate-ping shrink-0" />
                    )}
                    <span className="font-display text-[17px] font-semibold leading-tight text-[#F4F2EC]">
                      {isRecording ? "Tap to Stop & Audit" : "Tap to Speak"}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-[5px] bg-[#344E41]/80 border border-[#588157]/50 font-mono text-[10.5px] text-[#A3B18A]">
                      Saaras v4
                    </span>
                  </div>
                  <p className="text-[12.5px] text-[#DAD7CD] leading-snug">
                    {isRecording ? (
                      <span className="font-mono tabular-nums font-semibold text-[#FBF0EE]">
                        Listening {formatSeconds(recordSeconds)} · Speak freely
                      </span>
                    ) : (
                      "Ask in Hindi, Tamil, Telugu, Marathi, Kannada & more"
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
              className="lg:col-span-7 flex flex-col justify-between gap-2.5 rounded-[14px] bg-[#F4F2EC] border border-[#D8D5CA] focus-within:border-[#344E41] focus-within:bg-[#FDFCF9] transition-colors p-3.5"
            >
              <textarea
                rows={3}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void evaluateText(queryText);
                  }
                }}
                placeholder='e.g. "Myntra pe ₹7,499 Nike sneakers 50% off flash sale mein mil rahe hain, le loon kya?"'
                className="w-full resize-none bg-transparent text-[13.5px] text-[#16221B] placeholder:text-[#68756A] focus:outline-none leading-relaxed"
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-[#D8D5CA]">
                <span className="text-[11.5px] text-[#68756A]">
                  Persona:{" "}
                  <strong className="font-semibold text-[#344E41]">
                    {getPersonaName(selectedPersona)}
                  </strong>
                </span>
                <button
                  type="submit"
                  disabled={loading || !queryText.trim()}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] disabled:opacity-50 disabled:cursor-not-allowed text-[#F4F2EC] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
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
                      <Send className="h-3.5 w-3.5 text-[#A3B18A]" strokeWidth={1.6} />
                      <span>Check Spend</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Inline Mic or API Errors */}
          {micError && (
            <div className="rounded-[10px] bg-[#FAF3E6] border border-[#EAD4B0] px-3.5 py-2.5 text-[12.5px] text-[#9E5D14] flex items-start gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5"
                strokeWidth={1.6}
              />
              <span>{micError}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-[10px] bg-[#FBF0EE] border border-[#EFCBC5] px-3.5 py-2.5 text-[12.5px] text-[#B33A2A] flex items-start gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5"
                strokeWidth={1.6}
              />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 5 One-Click Multilingual Presets */}
          <div className="pt-2.5 border-t border-[#D8D5CA]">
            <div className="text-[11px] uppercase tracking-[0.09em] font-semibold text-[#68756A] mb-2">
              One-Click Multilingual Test Scenarios
            </div>
            <div className="flex flex-wrap gap-2">
              {DEMO_FIREWALL_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handlePresetClick(preset)}
                  className="min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#344E41] hover:bg-[#EBF2EA]/40 text-[12.5px] text-[#16221B] transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 text-left"
                >
                  <Sparkles
                    className="h-3.5 w-3.5 text-[#588157] shrink-0"
                    strokeWidth={1.6}
                  />
                  <span className="font-medium">{preset.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Live Evaluation Result Card */}
        {loading && (
          <section className="editorial-card p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-[#BFD7D2]">
            <div className="flex items-center gap-3.5">
              <div className="h-11 w-11 rounded-[11px] bg-[#E7F0EE] border border-[#BFD7D2] flex items-center justify-center shrink-0">
                <Loader2
                  className="h-5 w-5 text-[#284B45] animate-spin"
                  strokeWidth={1.75}
                />
              </div>
              <div>
                <div className="text-[14.5px] font-semibold text-[#16221B]">
                  Running Live Impulse Audit
                </div>
                <p className="text-[12.5px] text-[#3F4F45] mt-0.5">
                  {loadingLabel}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-[5px] bg-[#E7F0EE] text-[#284B45] border border-[#BFD7D2] font-mono text-[11px]">
                Sarvam Prism
              </span>
              <span className="px-2 py-0.5 rounded-[5px] bg-[#E9E6DD] text-[#3F4F45] border border-[#D8D5CA] font-mono text-[11px]">
                Sarvam 105B
              </span>
              <span className="px-2 py-0.5 rounded-[5px] bg-[#E9E6DD] text-[#3F4F45] border border-[#D8D5CA] font-mono text-[11px]">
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
            <div className="p-4 sm:p-5 border-b border-[#D8D5CA] flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 bg-[#F4F2EC]/70">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border text-[12px] font-semibold ${verdictMeta.badgeClass}`}
                  >
                    <verdictMeta.Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{verdictMeta.label}</span>
                  </span>
                  <span className="text-[12px] text-[#68756A]">
                    {verdictMeta.sublabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="font-display text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#16221B]">
                    {activeEval.itemName}
                  </h3>
                  <span className="font-display tabular-nums text-[22px] font-semibold text-[#16221B]">
                    {formatINR(activeEval.estimatedPriceInr)}
                  </span>
                </div>
              </div>

              {/* Sarvam Product Pills */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {activeEval.productsUsed.includes("Saaras v4") && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#E9E6DD] text-[#3F4F45] border border-[#D8D5CA] font-mono text-[11px]">
                    Saaras v4
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-[5px] bg-[#E7F0EE] text-[#284B45] border border-[#BFD7D2] font-mono tabular-nums text-[11px] font-medium">
                  Prism {activeEval.prism.latencyMs}ms
                </span>
                {activeEval.productsUsed.includes("Sarvam 105B") && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#E9E6DD] text-[#3F4F45] border border-[#D8D5CA] font-mono text-[11px]">
                    105B
                  </span>
                )}
                {activeEval.productsUsed.includes("Mayura") && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#E9E6DD] text-[#3F4F45] border border-[#D8D5CA] font-mono text-[11px]">
                    Mayura
                  </span>
                )}
                {activeEval.productsUsed.includes("Bulbul v4 Flash") && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#E9E6DD] text-[#3F4F45] border border-[#D8D5CA] font-mono text-[11px]">
                    Bulbul v4 Flash
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-5">
              {/* 3 Reality Translation Tiles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-[12px] bg-[#F4F2EC] border border-[#D8D5CA] p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.07em] font-semibold text-[#68756A]">
                    <span>Work Hours Cost</span>
                    <Timer className="h-3.5 w-3.5 text-[#344E41]" strokeWidth={1.6} />
                  </div>
                  <div className="mt-1.5 font-display tabular-nums text-[26px] font-semibold tracking-[-0.02em] text-[#16221B] leading-none">
                    {activeEval.workHoursCost.toFixed(1)} hrs
                  </div>
                  <div className="text-[11.5px] text-[#68756A] mt-1.5">
                    At {formatINR(hourlyRate)}/hr take-home rate
                  </div>
                </div>

                <div className="rounded-[12px] bg-[#F4F2EC] border border-[#D8D5CA] p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.07em] font-semibold text-[#68756A]">
                    <span>Savings Goal Delay</span>
                    <Clock className="h-3.5 w-3.5 text-[#9E5D14]" strokeWidth={1.6} />
                  </div>
                  <div className="mt-1.5 font-display tabular-nums text-[26px] font-semibold tracking-[-0.02em] text-[#9E5D14] leading-none">
                    +{activeEval.goalDelayDays} days
                  </div>
                  <div className="text-[11.5px] text-[#68756A] mt-1.5 truncate">
                    Pushes back {profile.savingsGoalName}
                  </div>
                </div>

                <div className="rounded-[12px] bg-[#F4F2EC] border border-[#D8D5CA] p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.07em] font-semibold text-[#68756A]">
                    <span>10-Yr SIP Opportunity Cost</span>
                    <TrendingUp
                      className="h-3.5 w-3.5 text-[#B33A2A]"
                      strokeWidth={1.6}
                    />
                  </div>
                  <div className="mt-1.5 font-display tabular-nums text-[26px] font-semibold tracking-[-0.02em] text-[#B33A2A] leading-none">
                    {formatINR(activeEval.tenYearSipValueInr)}
                  </div>
                  <div className="text-[11.5px] text-[#68756A] mt-1.5">
                    Compounded @ 12% Nifty 50 CAGR
                  </div>
                </div>
              </div>

              {/* Calibrated Sarvam Prism Probability Gauges + Persona Talkback */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left: Prism Probability Gauges */}
                <div className="lg:col-span-5 rounded-[12px] bg-[#E7F0EE]/80 border border-[#BFD7D2] p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-[0.08em] font-semibold text-[#284B45]">
                      Sarvam Prism Calibrated Scores
                    </span>
                    <span className="font-mono tabular-nums text-[11px] font-semibold text-[#284B45]">
                      {activeEval.prism.latencyMs}ms
                    </span>
                  </div>

                  {/* Regret Probability */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-[#16221B] font-medium">
                        14-Day Regret Probability
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#16221B]">
                        {Math.round(activeEval.prism.regretProbability * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#FDFCF9] border border-[#BFD7D2] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          activeEval.prism.regretProbability >= 0.7
                            ? "bg-[#B33A2A]"
                            : activeEval.prism.regretProbability >= 0.45
                              ? "bg-[#9E5D14]"
                              : "bg-[#284B45]"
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
                      <span className="text-[#16221B] font-medium">
                        Sale / FOMO Manipulation
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#16221B]">
                        {Math.round(activeEval.prism.fomoProbability * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#FDFCF9] border border-[#BFD7D2] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#284B45] transition-all"
                        style={{
                          width: `${Math.max(4, Math.round(activeEval.prism.fomoProbability * 100))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Spend Category */}
                  <div className="pt-2 border-t border-[#BFD7D2] flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="text-[#3F4F45]">Spend Category</span>
                    <span className="px-2.5 py-0.5 rounded-[6px] bg-[#FDFCF9] border border-[#BFD7D2] text-[#284B45] font-semibold text-[12px]">
                      {formatSpendCategory(activeEval.prism.spendCategory)}
                    </span>
                  </div>
                </div>

                {/* Right: Persona Voice Talkback Card */}
                <div className="lg:col-span-7 rounded-[12px] bg-[#FDFCF9] border border-[#D8D5CA] p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Volume2
                          className="h-4 w-4 text-[#344E41]"
                          strokeWidth={1.6}
                        />
                        <span className="text-[13.5px] font-semibold text-[#16221B]">
                          {getPersonaName(activeEval.persona)}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-[5px] bg-[#E9E6DD] text-[#3F4F45] border border-[#D8D5CA]">
                          {getPersonaTag(activeEval.persona)}
                        </span>
                      </div>
                      <span className="text-[11.5px] text-[#68756A]">
                        {getLanguageName(activeEval.detectedLanguage)}
                      </span>
                    </div>

                    <p className="text-[15px] sm:text-[15.5px] leading-[1.65] text-[#16221B] font-medium">
                      &ldquo;{activeEval.personaResponseNative}&rdquo;
                    </p>

                    {activeEval.personaResponseEnglish &&
                      activeEval.personaResponseEnglish.trim() !==
                        activeEval.personaResponseNative.trim() && (
                        <p className="text-[12.5px] leading-relaxed text-[#3F4F45] pt-2 border-t border-[#D8D5CA]">
                          {activeEval.personaResponseEnglish}
                        </p>
                      )}
                  </div>

                  {/* Crisp Bulbul v4 Flash Audio Player Bar */}
                  <div className="rounded-[11px] bg-[#E9E6DD] border border-[#D8D5CA] px-3.5 py-2.5">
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
                          className="h-11 w-11 rounded-full bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-sm"
                        >
                          {isPlaying ? (
                            <Pause className="h-4 w-4" strokeWidth={1.8} />
                          ) : (
                            <Play
                              className="h-4 w-4 translate-x-[1px] text-[#A3B18A]"
                              strokeWidth={1.8}
                            />
                          )}
                        </button>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="font-medium text-[#16221B] truncate">
                              {isPlaying
                                ? "Speaking via Bulbul v4 Flash..."
                                : autoplayBlocked
                                  ? "Tap Play to hear Bulbul v4 Flash voice"
                                  : "Bulbul v4 Flash Voice Talkback"}
                            </span>
                            <span className="font-mono tabular-nums text-[#3F4F45] shrink-0">
                              {formatSeconds(audioCurrent)} /{" "}
                              {audioDuration > 0
                                ? formatSeconds(audioDuration)
                                : "--:--"}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#D8D5CA] overflow-hidden">
                            <div
                              className="h-full bg-[#3A5A40] rounded-full transition-all"
                              style={{ width: `${audioProgressPct}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={replayAudio}
                          aria-label="Replay audio"
                          className="h-10 w-10 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] text-[#3F4F45] hover:text-[#16221B] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="h-4 w-4" strokeWidth={1.6} />
                        </button>
                      </div>
                    ) : (
                      <div className="text-[12px] text-[#68756A] flex items-center gap-2 py-1">
                        <Volume2 className="h-3.5 w-3.5" strokeWidth={1.6} />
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
              <div className="pt-3 border-t border-[#D8D5CA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[12.5px] text-[#3F4F45]">
                  Query audited:{" "}
                  <span className="text-[#16221B] font-medium">
                    &ldquo;{activeEval.queryText}&rdquo;
                  </span>
                </p>

                <button
                  type="button"
                  onClick={handleParkInCooldown}
                  disabled={isAlreadyParked}
                  className={`w-full sm:w-auto min-h-[44px] px-4 rounded-[9px] text-[13.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer ${
                    isAlreadyParked
                      ? "bg-[#EBF2EA] text-[#3A5A40] border border-[#C5D7C2] cursor-default"
                      : "bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC]"
                  }`}
                >
                  {isAlreadyParked ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                      <span>Parked in 48-Hour Cooldown Vault</span>
                    </>
                  ) : (
                    <>
                      <Clock className="h-4 w-4 text-[#A3B18A]" strokeWidth={1.6} />
                      <span className="tabular-nums">
                        Park in 48-Hour Vault (
                        {formatINR(activeEval.estimatedPriceInr)})
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Recent Evaluations Strip */}
            {firewallHistory.length > 1 && (
              <div className="px-4 sm:px-5 py-3 bg-[#F4F2EC] border-t border-[#D8D5CA] flex items-center gap-2 overflow-x-auto">
                <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.06em] font-semibold text-[#68756A] shrink-0 mr-1">
                  <History className="h-3.5 w-3.5" strokeWidth={1.6} />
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
                      className={`min-h-[36px] px-2.5 py-1 rounded-[8px] text-[12px] border shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        selected
                          ? "bg-[#FDFCF9] border-[#16221B] text-[#16221B] font-semibold"
                          : "bg-[#FDFCF9] border-[#D8D5CA] text-[#3F4F45] hover:border-[#B8C0A8]"
                      }`}
                    >
                      <span className="max-w-[140px] truncate">
                        {item.itemName}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#68756A]">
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
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
            <div>
              <h2 className="font-display text-[19px] sm:text-[20px] font-semibold tracking-[-0.02em] text-[#16221B]">
                48-Hour Cooldown Vault
              </h2>
              <p className="text-[12.5px] text-[#3F4F45] mt-0.5">
                Park impulsive buys for 48 hours. Skip them when the urge fades
                to add straight to your rescued cash ledger.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-[7px] bg-[#FAF3E6] border border-[#EAD4B0] text-[#9E5D14] text-[12px] font-medium font-mono tabular-nums">
                Cooling: {formatINR(totalCoolingValue)} ({coolingItems.length})
              </span>
              <span className="px-2.5 py-1 rounded-[7px] bg-[#EBF2EA] border border-[#C5D7C2] text-[#3A5A40] text-[12px] font-semibold font-mono tabular-nums">
                Vault Rescued: {formatINR(totalRescuedFromVault)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Cooling Now */}
            <div className="lg:col-span-7 editorial-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#D8D5CA] pb-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#9E5D14]" strokeWidth={1.6} />
                  <h3 className="text-[13.5px] font-semibold text-[#16221B]">
                    Cooling Now
                  </h3>
                </div>
                <span className="font-mono tabular-nums text-[12px] text-[#68756A]">
                  {coolingItems.length} item{coolingItems.length === 1 ? "" : "s"}
                </span>
              </div>

              {coolingItems.length === 0 ? (
                <div className="py-8 text-center text-[13px] text-[#68756A]">
                  No urges cooling right now. Test a purchase above and park it
                  here to beat flash-sale FOMO.
                </div>
              ) : (
                <ul className="divide-y divide-[#D8D5CA]">
                  {coolingItems.map((item) => (
                    <li
                      key={item.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[14px] font-semibold text-[#16221B]">
                            {item.itemName}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[#68756A]">
                          <span className="font-mono tabular-nums font-semibold text-[#16221B]">
                            {formatINR(item.priceInr)}
                          </span>
                          <span>·</span>
                          <span>{getPersonaName(item.personaUsed)}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums text-[#284B45]">
                            Regret {Math.round(item.regretProbability * 100)}%
                          </span>
                          <span>·</span>
                          <span className="font-mono tabular-nums text-[#9E5D14]">
                            {formatRemainingCooldown(item.unlocksAt, nowMs)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => resolveCooldown(item.id, "rescued")}
                          className="flex-1 sm:flex-none min-h-[42px] sm:min-h-[34px] px-3 rounded-[8px] bg-[#3A5A40] hover:bg-[#344E41] text-[#F4F2EC] text-[12px] font-medium font-mono tabular-nums inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                          <span>
                            Didn&apos;t Buy · +{formatINR(item.priceInr)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveCooldown(item.id, "bought")}
                          className="min-h-[42px] sm:min-h-[34px] px-3 rounded-[8px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] text-[#3F4F45] hover:text-[#16221B] text-[12px] font-medium transition-colors cursor-pointer"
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
              <div className="flex items-center justify-between border-b border-[#D8D5CA] pb-2.5">
                <div className="flex items-center gap-2">
                  <IndianRupee
                    className="h-4 w-4 text-[#3A5A40]"
                    strokeWidth={1.6}
                  />
                  <h3 className="text-[13.5px] font-semibold text-[#16221B]">
                    Rescued History
                  </h3>
                </div>
                <span className="font-mono tabular-nums text-[12.5px] font-semibold text-[#3A5A40]">
                  +{formatINR(totalRescuedFromVault)}
                </span>
              </div>

              {historyItems.length === 0 ? (
                <div className="py-8 text-center text-[13px] text-[#68756A]">
                  Skipped purchases will appear here as verified cash saved.
                </div>
              ) : (
                <ul className="divide-y divide-[#D8D5CA]">
                  {historyItems.map((item) => {
                    const rescued = item.status === "rescued";
                    return (
                      <li
                        key={item.id}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-[#16221B] truncate">
                            {item.itemName}
                          </div>
                          <div className="text-[11.5px] text-[#68756A] mt-0.5">
                            {getPersonaName(item.personaUsed)} · Regret{" "}
                            <span className="font-mono tabular-nums">
                              {Math.round(item.regretProbability * 100)}%
                            </span>
                          </div>
                        </div>

                        {rescued ? (
                          <span className="px-2 py-0.5 rounded-[6px] bg-[#EBF2EA] border border-[#C5D7C2] text-[#3A5A40] font-mono tabular-nums text-[12px] font-semibold shrink-0">
                            +{formatINR(item.priceInr)}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-[6px] bg-[#E9E6DD] border border-[#D8D5CA] text-[#68756A] font-mono tabular-nums text-[12px] shrink-0">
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
