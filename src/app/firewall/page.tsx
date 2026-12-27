"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  Check,
  Clock,
  Loader2,
  Mic,
  Pause,
  Play,
  SendHorizontal,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LiftText } from "@/components/LiftText";
import { useChupkeSe } from "@/lib/store";
import {
  DISCUSSION_STYLE_OPTIONS,
  FIREWALL_PERSONAS,
  formatINR,
  formatINRCompact,
  getPersonaConfig,
  REBUTTAL_STYLE_OPTIONS,
  resolveFirewallPersonaFromPreferences,
} from "@/lib/finance";
import { DEMO_FIREWALL_PRESETS } from "@/lib/demo-packs";
import {
  SUPPORTED_LANGUAGES,
  type FirewallEvaluation,
  type FirewallPersonaId,
  type FirewallTurn,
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

const FOLLOWUP_CHIPS = [
  "I need it for work",
  "What if I wait till salary?",
] as const;

const SPRING_PILL = { type: "spring" as const, stiffness: 460, damping: 34 };
const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getVerdictMeta(verdict: FirewallEvaluation["prism"]["verdict"]) {
  if (verdict === "hard_block") {
    return {
      label: "Skip It",
      badgeClass:
        "bg-[var(--danger-bg)] text-[var(--danger)] border-[var(--danger-border)]",
    };
  }
  if (verdict === "approve") {
    return {
      label: "Okay to Buy",
      badgeClass:
        "bg-[var(--safe-bg)] text-[var(--safe)] border-[var(--safe-border)]",
    };
  }
  return {
    label: "48h Cooldown",
    badgeClass:
      "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn-border)]",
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

function FirewallQueryHandler({
  onQuery,
}: {
  onQuery: (combined: string) => void;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const lastProcessedQueryRef = useRef<string | null>(null);
  const onQueryRef = useRef(onQuery);

  useEffect(() => {
    onQueryRef.current = onQuery;
  }, [onQuery]);

  useEffect(() => {
    const prefill = searchParams.get("prefill")?.trim() ?? "";
    const sharedTitle = searchParams.get("shared_title")?.trim() ?? "";
    const sharedText = searchParams.get("shared_text")?.trim() ?? "";
    const sharedUrl = searchParams.get("shared_url")?.trim() ?? "";

    let combined = "";
    if (prefill) {
      combined = prefill;
    } else if (sharedTitle || sharedText || sharedUrl) {
      const parts: string[] = [];
      if (sharedTitle && !sharedText.includes(sharedTitle)) {
        parts.push(sharedTitle);
      }
      if (sharedText) {
        parts.push(sharedText);
      }
      if (sharedUrl && !sharedText.includes(sharedUrl)) {
        parts.push(sharedUrl);
      }
      combined = parts.join(" — ").trim();
    }

    if (!combined) {
      lastProcessedQueryRef.current = null;
      return;
    }

    const normalizedQuery = new URLSearchParams({
      prefill,
      shared_title: sharedTitle,
      shared_text: sharedText,
      shared_url: sharedUrl,
    }).toString();

    if (lastProcessedQueryRef.current === normalizedQuery) return;

    const timerId = window.setTimeout(() => {
      if (lastProcessedQueryRef.current === normalizedQuery) return;
      lastProcessedQueryRef.current = normalizedQuery;
      router.replace(pathname, { scroll: false });
      onQueryRef.current(combined);
    }, 0);

    return () => window.clearTimeout(timerId);
  }, [searchParams, router, pathname]);

  return null;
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

  const autoAssignedPersona = useMemo<FirewallPersonaId>(
    () =>
      profile.preferredPersona ??
      resolveFirewallPersonaFromPreferences(
        profile.discussionStyle,
        profile.rebuttalStyle
      ),
    [profile.preferredPersona, profile.discussionStyle, profile.rebuttalStyle]
  );

  const [sessionPersonaOverride, setSessionPersonaOverride] =
    useState<FirewallPersonaId | null>(null);
  const [showPersonaSwitcher, setShowPersonaSwitcher] = useState(false);
  const selectedPersona = sessionPersonaOverride ?? autoAssignedPersona;
  const activePersonaConfig = getPersonaConfig(selectedPersona);
  const activeDiscussionMeta =
    DISCUSSION_STYLE_OPTIONS.find(
      (opt) => opt.id === (profile.discussionStyle ?? "firm_disapproval")
    ) ?? DISCUSSION_STYLE_OPTIONS[0];
  const activeRebuttalMeta =
    REBUTTAL_STYLE_OPTIONS.find(
      (opt) => opt.id === (profile.rebuttalStyle ?? "challenge_excuses")
    ) ?? REBUTTAL_STYLE_OPTIONS[0];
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

  // Multi-turn follow-up debate state
  const [debateTurns, setDebateTurns] = useState<FirewallTurn[]>([]);
  const [followUpInput, setFollowUpInput] = useState("");
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [playingTurnIdx, setPlayingTurnIdx] = useState<number | null>(null);
  const turnAudioRef = useRef<HTMLAudioElement | null>(null);
  const switchingTurnRef = useRef(false);
  const pendingTurnIdxRef = useRef<number | null>(null);
  const followUpAbortRef = useRef<AbortController | null>(null);
  const activeEvalIdRef = useRef<string | null>(activeEval?.id ?? null);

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
    activeEvalIdRef.current = activeEval?.id ?? null;
  }, [activeEval?.id]);

  useEffect(() => {
    return () => {
      followUpAbortRef.current?.abort();
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopAllAudio = useCallback(() => {
    switchingTurnRef.current = false;
    pendingTurnIdxRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (turnAudioRef.current) {
      turnAudioRef.current.pause();
    }
    setIsPlaying(false);
    setPlayingTurnIdx(null);
  }, []);

  const abortInFlightFollowUp = useCallback(() => {
    if (followUpAbortRef.current) {
      followUpAbortRef.current.abort();
      followUpAbortRef.current = null;
    }
    setFollowUpLoading(false);
  }, []);

  const playTurnAudio = useCallback((idx: number, audioDataUrl: string) => {
    const turnAudio = turnAudioRef.current;
    if (!turnAudio) return;

    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
    }

    switchingTurnRef.current = true;
    pendingTurnIdxRef.current = idx;
    setPlayingTurnIdx(idx);

    turnAudio.src = audioDataUrl;
    turnAudio.load();
    turnAudio
      .play()
      .then(() => {
        if (pendingTurnIdxRef.current === idx) {
          switchingTurnRef.current = false;
          setPlayingTurnIdx(idx);
        }
      })
      .catch(() => {
        if (pendingTurnIdxRef.current === idx) {
          switchingTurnRef.current = false;
          pendingTurnIdxRef.current = null;
          setPlayingTurnIdx(null);
        }
      });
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
      if (turnAudioRef.current && !turnAudioRef.current.paused) {
        switchingTurnRef.current = false;
        pendingTurnIdxRef.current = null;
        turnAudioRef.current.pause();
        setPlayingTurnIdx(null);
      }
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [activeEval]);

  const toggleTurnAudio = useCallback(
    (idx: number, audioDataUrl?: string | null) => {
      const turnAudio = turnAudioRef.current;
      if (!turnAudio || !audioDataUrl) return;

      if (playingTurnIdx === idx && !turnAudio.paused) {
        switchingTurnRef.current = false;
        pendingTurnIdxRef.current = null;
        turnAudio.pause();
        setPlayingTurnIdx(null);
        return;
      }

      playTurnAudio(idx, audioDataUrl);
    },
    [playingTurnIdx, playTurnAudio]
  );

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

      stopAllAudio();
      abortInFlightFollowUp();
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

        stopAllAudio();
        abortInFlightFollowUp();
        setAudioCurrent(0);
        setAudioDuration(0);
        setDebateTurns([]);
        setFollowUpInput("");
        setFollowUpError(null);
        activeEvalIdRef.current = data.id;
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
      stopAllAudio,
      abortInFlightFollowUp,
    ]
  );

  const evaluateAudioBlob = useCallback(
    async (blob: Blob) => {
      stopAllAudio();
      abortInFlightFollowUp();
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
        stopAllAudio();
        abortInFlightFollowUp();
        setAudioCurrent(0);
        setAudioDuration(0);
        setDebateTurns([]);
        setFollowUpInput("");
        setFollowUpError(null);
        activeEvalIdRef.current = data.id;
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
      stopAllAudio,
      abortInFlightFollowUp,
    ]
  );

  const handleUrlQuery = useCallback(
    (combined: string) => {
      setQueryText(combined);
      void evaluateText(combined);
    },
    [evaluateText]
  );

  const handleFollowUpSubmit = useCallback(
    async (replyText: string) => {
      const trimmed = replyText.trim();
      if (!trimmed || !activeEval || followUpLoading) return;

      const evalId = activeEval.id;
      activeEvalIdRef.current = evalId;

      followUpAbortRef.current?.abort();
      const controller = new AbortController();
      followUpAbortRef.current = controller;

      setFollowUpLoading(true);
      setFollowUpError(null);

      const historyPayload: FirewallTurn[] = [
        { role: "user", content: activeEval.queryText },
        {
          role: "assistant",
          content: activeEval.personaResponseNative,
          englishContent: activeEval.personaResponseEnglish,
        },
        ...debateTurns.map((turn) => ({
          role: turn.role,
          content: turn.content,
          englishContent: turn.englishContent,
        })),
      ];

      const userTurn: FirewallTurn = { role: "user", content: trimmed };
      const assistantTurnIdx = debateTurns.length + 1;

      setDebateTurns((prev) => [...prev, userTurn]);
      setFollowUpInput("");

      try {
        const response = await fetch("/api/firewall", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            queryText: trimmed,
            persona: activeEval.persona,
            language: selectedLang,
            profile,
            monthlyLeaksInr: totalMonthlyLeaksInr,
            history: historyPayload,
            itemName: activeEval.itemName,
            estimatedPriceInr: activeEval.estimatedPriceInr,
          }),
          signal: controller.signal,
        });

        const data = (await response.json()) as FirewallEvaluation & {
          error?: string;
        };

        if (controller.signal.aborted || activeEvalIdRef.current !== evalId) {
          return;
        }

        if (!response.ok || data.error) {
          throw new Error(data.error || "Could not send follow-up.");
        }

        const assistantTurn: FirewallTurn = {
          role: "assistant",
          content: data.personaResponseNative,
          englishContent: data.personaResponseEnglish,
          audioDataUrl: data.audioDataUrl ?? null,
        };

        setDebateTurns((prev) => [...prev, assistantTurn]);

        if (assistantTurn.audioDataUrl) {
          playTurnAudio(assistantTurnIdx, assistantTurn.audioDataUrl);
        }
      } catch (err) {
        if (
          (err instanceof DOMException && err.name === "AbortError") ||
          controller.signal.aborted ||
          activeEvalIdRef.current !== evalId
        ) {
          return;
        }
        setDebateTurns((prev) => prev.slice(0, -1));
        setFollowUpInput(trimmed);
        setFollowUpError(
          err instanceof Error ? err.message : "Could not send follow-up."
        );
      } finally {
        if (followUpAbortRef.current === controller) {
          followUpAbortRef.current = null;
          setFollowUpLoading(false);
        }
      }
    },
    [
      activeEval,
      debateTurns,
      followUpLoading,
      selectedLang,
      profile,
      totalMonthlyLeaksInr,
      playTurnAudio,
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
    stopAllAudio();
    abortInFlightFollowUp();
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
  }, [evaluateAudioBlob, stopAllAudio, abortInFlightFollowUp]);

  const handleSampleClick = (sample: QuickFirewallSample) => {
    stopAllAudio();
    abortInFlightFollowUp();
    setLangOverride(sample.language);
    setQueryText(sample.text);
    void evaluateText(sample.text, selectedPersona, sample.language);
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
      monthlyIncomeInr: Math.round(
        Math.max(10000, Number(draftIncome) || 75000)
      ),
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
      <Suspense fallback={null}>
        <FirewallQueryHandler onQuery={handleUrlQuery} />
      </Suspense>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Persona Switcher + Dark Voice & Text Input Hero */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. Auto-Assigned Voice Profile + Subtle Side Switch Option */}
          <section aria-label="Firewall voice">
            <div className="rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3.5 py-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-[var(--ink-primary)] truncate">
                      {activePersonaConfig.name}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-well)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] shrink-0">
                      {sessionPersonaOverride || profile.personaManuallyOverridden
                        ? "Custom voice"
                        : "Auto-matched"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)] truncate">
                    {activeDiscussionMeta.shortLabel} ·{" "}
                    {activeRebuttalMeta.shortLabel}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPersonaSwitcher((prev) => !prev)}
                  aria-expanded={showPersonaSwitcher}
                  className="h-8 px-2.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-well)] hover:border-[var(--border-strong)] text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <SlidersHorizontal className="h-3 w-3" strokeWidth={1.9} />
                  <span>{showPersonaSwitcher ? "Done" : "Switch"}</span>
                </button>
              </div>

              <AnimatePresence initial={false}>
                {showPersonaSwitcher && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden"
                  >
                    <div
                      role="tablist"
                      aria-label="Override firewall voice"
                      className="pt-2 border-t border-[var(--border-hairline)] grid grid-cols-3 items-center gap-1"
                    >
                      {FIREWALL_PERSONAS.map((persona) => {
                        const active = selectedPersona === persona.id;
                        return (
                          <button
                            key={persona.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                              setSessionPersonaOverride(
                                persona.id === autoAssignedPersona
                                  ? null
                                  : persona.id
                              );
                            }}
                            className={`relative min-h-[34px] px-2 rounded-full text-[12px] font-medium transition-colors cursor-pointer truncate ${
                              active
                                ? "text-[var(--btn-primary-ink)] font-semibold"
                                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] bg-[var(--bg-well)]"
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="firewall-persona-pill"
                                transition={SPRING_PILL}
                                className="absolute inset-0 rounded-full bg-[var(--btn-primary-bg)]"
                              />
                            )}
                            <span className="relative z-10">
                              {persona.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          {/* 2. Dark Voice & Text Input Hero (with Engraved Banknote ₹ Watermark) */}
          <section className="forest-dark-card p-4 sm:p-5 space-y-5">
            {/* Top corner controls: Reply language + tiny Income · Edit */}
            <div className="flex items-center justify-between gap-2">
              <select
                aria-label="Reply language"
                value={selectedLang}
                onChange={(e) =>
                  setLangOverride(e.target.value as IndianLanguageCode)
                }
                className="h-8 px-2.5 rounded-[8px] bg-black/25 border border-[var(--hero-border)] text-[12px] text-[var(--hero-ink)] focus:outline-none focus:border-[var(--hero-muted)]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option
                    key={lang.code}
                    value={lang.code}
                    className="bg-[var(--forest-obsidian)] text-[var(--hero-ink)]"
                  >
                    {lang.nativeName}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleToggleEditReality}
                className="h-8 px-2.5 rounded-[8px] bg-black/25 border border-[var(--hero-border)] hover:border-[var(--hero-muted)] text-[12px] text-[var(--hero-ink)] tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Income {formatINRCompact(profile.monthlyIncomeInr)}</span>
                <span className="text-[var(--hero-muted)]">·</span>
                <span className="text-[var(--hero-muted)]">
                  {editingReality ? "Close" : "Edit"}
                </span>
              </button>
            </div>

            {/* Inline Compact Income Editor */}
            <AnimatePresence>
              {editingReality && (
                <motion.form
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handleSaveReality}
                  className="rounded-[10px] bg-black/25 border border-[var(--hero-border)] p-3 grid grid-cols-2 gap-2.5 items-end"
                >
                  <div>
                    <label className="block text-[11px] text-[var(--hero-muted)] mb-1">
                      Income (₹/mo)
                    </label>
                    <input
                      type="number"
                      min={10000}
                      step={1000}
                      value={draftIncome}
                      onChange={(e) => setDraftIncome(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-[7px] bg-black/30 border border-[var(--hero-border)] text-[13px] tabular-nums text-[var(--hero-ink)] focus:outline-none focus:border-[var(--hero-muted)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--hero-muted)] mb-1">
                      Hours / mo
                    </label>
                    <input
                      type="number"
                      min={40}
                      max={350}
                      value={draftHours}
                      onChange={(e) => setDraftHours(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-[7px] bg-black/30 border border-[var(--hero-border)] text-[13px] tabular-nums text-[var(--hero-ink)] focus:outline-none focus:border-[var(--hero-muted)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--hero-muted)] mb-1">
                      Goal
                    </label>
                    <input
                      type="text"
                      value={draftGoalName}
                      onChange={(e) => setDraftGoalName(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-[7px] bg-black/30 border border-[var(--hero-border)] text-[13px] text-[var(--hero-ink)] focus:outline-none focus:border-[var(--hero-muted)]"
                    />
                  </div>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    className="btn-lift btn-lift-hero-solid h-9 px-3 rounded-[7px] bg-[var(--hero-ink)] text-[var(--hero-to)] text-[12.5px] font-semibold inline-flex items-center justify-center cursor-pointer"
                  >
                    <LiftText>Save</LiftText>
                  </motion.button>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Centered Big Clean Mic Orb */}
            <div className="flex flex-col items-center py-2">
              <div className="relative flex items-center justify-center">
                <AnimatePresence>
                  {isRecording && (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.9, opacity: 0.65 }}
                      animate={{
                        scale: [1, 1.44, 1],
                        opacity: [0.6, 0, 0.6],
                      }}
                      exit={{ scale: 0.9, opacity: 0 }}
                      transition={{
                        duration: 1.5,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      className="absolute inset-0 rounded-full bg-[var(--danger)] pointer-events-none"
                    />
                  )}
                </AnimatePresence>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  disabled={loading}
                  onClick={
                    isRecording ? stopRecording : () => void startRecording()
                  }
                  aria-label={isRecording ? "Stop listening" : "Tap to speak"}
                  className={`relative z-10 h-16 w-16 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                    isRecording
                      ? "bg-[var(--danger-bg)] border border-[var(--danger)] text-[var(--danger)] ring-8 ring-[var(--danger)]/20"
                      : "bg-[var(--forest-moss)] hover:bg-[var(--forest-deep)] text-[var(--hero-ink)] ring-8 ring-[var(--forest-sage)]/20"
                  }`}
                >
                  {isRecording ? (
                    <Square className="h-5 w-5 fill-current" strokeWidth={1.8} />
                  ) : (
                    <Mic className="h-6 w-6" strokeWidth={1.8} />
                  )}
                </motion.button>
              </div>
              <span className="mt-3 text-[13px] font-medium text-[var(--hero-ink)]/90 tabular-nums">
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
                className="flex-1 min-w-0 h-11 px-3.5 rounded-[10px] bg-black/25 border border-[var(--hero-border)] focus:border-[var(--hero-muted)] text-[13.5px] text-[var(--hero-ink)] placeholder:text-[var(--hero-muted)]/65 focus:outline-none"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                disabled={loading || !queryText.trim()}
                className="btn-lift btn-lift-hero-solid h-11 px-4 rounded-[10px] bg-[var(--hero-ink)] disabled:opacity-50 text-[var(--hero-to)] text-[13.5px] font-semibold inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : (
                  <LiftText>Check</LiftText>
                )}
              </motion.button>
            </form>

            {/* 4 Tiny 1-Line Sample Chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SAMPLES.map((sample) => (
                <motion.button
                  key={sample.id}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={loading}
                  onClick={() => handleSampleClick(sample)}
                  className="btn-lift btn-lift-hero-ghost h-8 px-3 rounded-full bg-black/25 border border-[var(--hero-border)] text-[12px] text-[var(--hero-ink)]/85 cursor-pointer disabled:opacity-50"
                >
                  <span>{sample.label}</span>
                </motion.button>
              ))}
            </div>

            {(micError || errorMsg) && (
              <div className="rounded-[9px] bg-[var(--danger)]/20 border border-[var(--danger)]/40 px-3 py-2 text-[12.5px] text-[var(--hero-ink)] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.7}
                  />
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
        </div>

        {/* Right Column: Verdict Card + Multi-Turn Debate on top, Cooldown Vault below */}
        <div className="lg:col-span-7 space-y-5">
          {/* Loading Bar */}
          <AnimatePresence>
            {loading && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="editorial-card px-4 py-3.5 flex items-center gap-2.5 text-[13px] font-medium text-[var(--prism)] border-[var(--prism-border)]"
              >
                <Loader2
                  className="h-4 w-4 animate-spin shrink-0"
                  strokeWidth={2}
                />
                <span>Checking spend...</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Verdict Card + Multi-Turn Follow-Up Debate */}
          <AnimatePresence mode="wait">
            {activeEval && verdictMeta && !loading ? (
              <motion.section
                key={activeEval.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                className="editorial-card p-4 sm:p-5 space-y-4"
              >
                {/* Top Row: Verdict Pill + Item & Hero Amount */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[12px] font-semibold ${verdictMeta.badgeClass}`}
                    >
                      {verdictMeta.label}
                    </span>
                    <h2 className="text-[16px] font-semibold text-[var(--ink-primary)] truncate">
                      {activeEval.itemName}
                    </h2>
                  </div>
                  <div className="font-display tabular-nums text-[26px] sm:text-[30px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] leading-none shrink-0">
                    {formatINR(activeEval.estimatedPriceInr)}
                  </div>
                </div>

                {/* 3 Crisp Inline Numbers */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] tabular-nums text-[var(--ink-secondary)] py-2.5 border-y border-[var(--border-hairline)]">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {activeEval.workHoursCost.toFixed(1)}h work
                  </span>
                  <span className="text-[var(--border-strong)]">·</span>
                  <span className="font-semibold text-[var(--warn)]">
                    +{activeEval.goalDelayDays}d goal
                  </span>
                  <span className="text-[var(--border-strong)]">·</span>
                  <span className="font-semibold text-[var(--danger)]">
                    {formatINRCompact(activeEval.tenYearSipValueInr)} SIP
                  </span>
                </div>

                {/* 2 Compact Slim Sarvam Prism Probability Bars */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-[var(--ink-secondary)]">
                        Regret
                      </span>
                      <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                        {regretPct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-well)] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(4, regretPct)}%` }}
                        transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                        className={`h-full rounded-full ${
                          regretPct >= 70
                            ? "bg-[var(--danger)]"
                            : regretPct >= 45
                              ? "bg-[var(--warn)]"
                              : "bg-[var(--safe)]"
                        }`}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-[var(--ink-secondary)]">FOMO</span>
                      <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                        {fomoPct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-well)] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(4, fomoPct)}%` }}
                        transition={{
                          duration: 0.55,
                          delay: 0.08,
                          ease: EASE_OUT_EXPO,
                        }}
                        className="h-full rounded-full bg-[var(--prism)]"
                      />
                    </div>
                  </div>
                </div>

                {/* Persona Reply + Play Voice + Multi-Turn Debate */}
                <div className="rounded-[12px] bg-[var(--bg-well)]/70 border border-[var(--border-hairline)] p-3.5 space-y-3">
                  <p className="text-[14.5px] leading-relaxed text-[var(--ink-primary)]">
                    {activeEval.personaResponseNative}
                  </p>
                  {activeEval.personaResponseEnglish &&
                    activeEval.personaResponseEnglish.trim() !==
                      activeEval.personaResponseNative.trim() && (
                      <p className="text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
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
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={toggleAudioPlayback}
                        className="btn-lift btn-lift-primary min-h-[36px] px-3.5 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[12.5px] font-medium inline-flex items-center shrink-0 cursor-pointer"
                      >
                        <LiftText>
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
                        </LiftText>
                      </motion.button>

                      <div className="flex-1 h-1.5 rounded-full bg-[var(--border-hairline)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--safe)] rounded-full transition-all"
                          style={{ width: `${audioProgressPct}%` }}
                        />
                      </div>

                      <span className="text-[11px] text-[var(--ink-muted)] shrink-0">
                        Bulbul v4
                      </span>
                    </div>
                  )}

                  <audio
                    ref={turnAudioRef}
                    preload="metadata"
                    onPlay={() => {
                      switchingTurnRef.current = false;
                      if (pendingTurnIdxRef.current !== null) {
                        setPlayingTurnIdx(pendingTurnIdxRef.current);
                      }
                    }}
                    onEnded={() => {
                      switchingTurnRef.current = false;
                      pendingTurnIdxRef.current = null;
                      setPlayingTurnIdx(null);
                    }}
                    onPause={() => {
                      if (switchingTurnRef.current) return;
                      setPlayingTurnIdx(null);
                    }}
                    className="hidden"
                  />

                  {/* Multi-Turn Follow-Up Debate */}
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
                    {debateTurns.length > 0 && (
                      <div className="space-y-2">
                        {debateTurns.map((turn, idx) =>
                          turn.role === "user" ? (
                            <div
                              key={`turn-${idx}`}
                              className="flex justify-end"
                            >
                              <div className="max-w-[85%] rounded-[10px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] px-3 py-1.5 text-[13px] leading-snug">
                                {turn.content}
                              </div>
                            </div>
                          ) : (
                            <div
                              key={`turn-${idx}`}
                              className="rounded-[10px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] p-3 space-y-2"
                            >
                              <p className="text-[13.5px] leading-relaxed text-[var(--ink-primary)]">
                                {turn.content}
                              </p>
                              {turn.englishContent &&
                                turn.englishContent.trim() !==
                                  turn.content.trim() && (
                                  <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">
                                    {turn.englishContent}
                                  </p>
                                )}
                              {turn.audioDataUrl && (
                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.96 }}
                                    onClick={() =>
                                      toggleTurnAudio(idx, turn.audioDataUrl)
                                    }
                                    className="btn-lift btn-lift-primary min-h-[30px] px-3 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[11.5px] font-medium inline-flex items-center cursor-pointer"
                                  >
                                    <LiftText>
                                      {playingTurnIdx === idx ? (
                                        <>
                                          <Pause
                                            className="h-3 w-3"
                                            strokeWidth={2}
                                          />
                                          <span>Pause</span>
                                        </>
                                      ) : (
                                        <>
                                          <Play
                                            className="h-3 w-3"
                                            strokeWidth={2}
                                          />
                                          <span>Play Voice</span>
                                        </>
                                      )}
                                    </LiftText>
                                  </motion.button>
                                  <span className="text-[11px] text-[var(--ink-muted)]">
                                    Bulbul v4
                                  </span>
                                </div>
                              )}
                            </div>
                          )
                        )}
                      </div>
                    )}

                    {/* 2 Compact Follow-Up Chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {FOLLOWUP_CHIPS.map((chip) => (
                        <motion.button
                          key={chip}
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          disabled={followUpLoading}
                          onClick={() => void handleFollowUpSubmit(chip)}
                          className="btn-lift btn-lift-surface h-7 px-2.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[11.5px] font-medium text-[var(--ink-secondary)] cursor-pointer disabled:opacity-50"
                        >
                          <span>{chip}</span>
                        </motion.button>
                      ))}
                    </div>

                    {/* Single-line Follow-Up Input */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleFollowUpSubmit(followUpInput);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={followUpInput}
                        onChange={(e) => setFollowUpInput(e.target.value)}
                        disabled={followUpLoading}
                        placeholder="Reply back..."
                        className="flex-1 min-w-0 h-9 px-3 rounded-[9px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] focus:border-[var(--border-strong)] text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none disabled:opacity-60"
                      />
                      <motion.button
                        type="submit"
                        whileTap={{ scale: 0.95 }}
                        disabled={followUpLoading || !followUpInput.trim()}
                        aria-label="Send reply"
                        className="btn-lift btn-lift-primary h-9 w-9 rounded-[9px] bg-[var(--btn-primary-bg)] disabled:opacity-45 text-[var(--btn-primary-ink)] inline-flex items-center justify-center cursor-pointer shrink-0"
                      >
                        {followUpLoading ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            strokeWidth={2}
                          />
                        ) : (
                          <SendHorizontal
                            className="h-3.5 w-3.5"
                            strokeWidth={1.9}
                          />
                        )}
                      </motion.button>
                    </form>

                    {followUpError && (
                      <div className="text-[12px] text-[var(--danger)] flex items-center gap-1.5">
                        <AlertTriangle
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={1.7}
                        />
                        <span>{followUpError}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 1 Clear Primary Button */}
                <motion.button
                  type="button"
                  whileTap={isAlreadyParked ? undefined : { scale: 0.98 }}
                  onClick={handleParkInCooldown}
                  disabled={isAlreadyParked}
                  className={`w-full min-h-[44px] rounded-[10px] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                    isAlreadyParked
                      ? "bg-[var(--safe-bg)] text-[var(--safe)] border border-[var(--safe-border)] cursor-default"
                      : "btn-lift btn-lift-primary bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                  }`}
                >
                  {isAlreadyParked ? (
                    <>
                      <Check className="h-4 w-4" strokeWidth={2} />
                      <span>Held for 48h</span>
                    </>
                  ) : (
                    <LiftText>
                      <Clock className="h-4 w-4 opacity-80" strokeWidth={1.8} />
                      <span>Hold for 48h</span>
                    </LiftText>
                  )}
                </motion.button>
              </motion.section>
            ) : !loading ? (
              <motion.section
                key="firewall-empty"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                className="editorial-card p-7 sm:p-9 text-center flex flex-col items-center justify-center gap-2.5"
              >
                <div className="h-10 w-10 rounded-[11px] bg-[var(--bg-well)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--ink-secondary)]">
                  <ShieldAlert className="h-5 w-5" strokeWidth={1.7} />
                </div>
                <p className="text-[13.5px] font-medium text-[var(--ink-secondary)] max-w-sm leading-relaxed">
                  Speak, type, or pick a sample to see the work-hour and 10-year
                  SIP reality before you buy
                </p>
              </motion.section>
            ) : null}
          </AnimatePresence>

          {/* On hold & past decisions — 48-Hour Cooldown Vault */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] uppercase tracking-[0.08em] font-semibold text-[var(--ink-muted)]">
                On hold &amp; past decisions
              </h2>
              <span className="text-[12px] tabular-nums text-[var(--ink-muted)]">
                {sortedCooldowns.length}
              </span>
            </div>

            {sortedCooldowns.length === 0 ? (
              <div className="editorial-card px-4 py-6 text-center text-[13px] text-[var(--ink-muted)]">
                No items on hold yet.
              </div>
            ) : (
              <ul className="editorial-card divide-y divide-[var(--border-hairline)]">
                {sortedCooldowns.map((item) => (
                  <li
                    key={item.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[13.5px] font-medium text-[var(--ink-primary)] truncate">
                          {item.itemName}
                        </span>
                        <span className="text-[13px] tabular-nums font-semibold text-[var(--ink-secondary)] shrink-0">
                          {formatINR(item.priceInr)}
                        </span>
                      </div>
                      {item.status === "cooling" && (
                        <div className="inline-flex items-center gap-1 text-[11.5px] tabular-nums font-medium text-[var(--warn)]">
                          <Clock className="h-3 w-3" strokeWidth={1.8} />
                          <span>
                            {formatRemainingCooldown(item.unlocksAt, nowMs)}
                          </span>
                        </div>
                      )}
                    </div>

                    {item.status === "cooling" ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          onClick={() => resolveCooldown(item.id, "rescued")}
                          className="btn-lift btn-lift-safe min-h-[32px] px-2.5 rounded-[7px] bg-[var(--safe-bg)] border border-[var(--safe-border)] text-[var(--safe)] text-[12px] font-semibold cursor-pointer"
                        >
                          <span>Skip purchase</span>
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          onClick={() => resolveCooldown(item.id, "bought")}
                          className="btn-lift btn-lift-surface min-h-[32px] px-2.5 rounded-[7px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] text-[12px] font-medium cursor-pointer"
                        >
                          <span>Bought</span>
                        </motion.button>
                      </div>
                    ) : item.status === "rescued" ? (
                      <span className="self-start sm:self-center px-2 py-0.5 rounded-[6px] bg-[var(--safe-bg)] border border-[var(--safe-border)] text-[var(--safe)] text-[11.5px] font-semibold shrink-0">
                        Skipped
                      </span>
                    ) : (
                      <span className="self-start sm:self-center px-2 py-0.5 rounded-[6px] bg-[var(--bg-well)] border border-[var(--border-hairline)] text-[var(--ink-muted)] text-[11.5px] font-medium shrink-0">
                        Bought
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
