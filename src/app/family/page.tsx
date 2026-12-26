"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  Headphones,
  Loader2,
  Mic,
  Pause,
  Play,
  Share2,
  Square,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useChupkeSe } from "@/lib/store";
import { formatINR } from "@/lib/finance";
import { DEMO_FAMILY_PRESETS } from "@/lib/demo-packs";
import {
  SUPPORTED_LANGUAGES,
  type FamilyEntry,
  type IndianLanguageCode,
  type SarvamProductTag,
} from "@/types/chupkese";

type FeedFilter = "all" | "flagged";

interface MemberPreset {
  id: string;
  pillLabel: string;
  memberName: string;
  memberRole: string;
}

const MEMBER_PILLS: MemberPreset[] = [
  { id: "mom", pillLabel: "Mom", memberName: "Sunita Devi", memberRole: "Mother" },
  { id: "dad", pillLabel: "Dad", memberName: "Subramanian", memberRole: "Father" },
  { id: "dadi", pillLabel: "Dadi", memberName: "Kamala Dadi", memberRole: "Grandmother" },
  { id: "self", pillLabel: "Self", memberName: "Arjun", memberRole: "Self" },
];

const QUICK_FAMILY_SAMPLES = [
  {
    preset: DEMO_FAMILY_PRESETS[0],
    label: "Mom · Pharmacy",
    memberId: "mom",
  },
  {
    preset: DEMO_FAMILY_PRESETS[1],
    label: "Dad · Electricity",
    memberId: "dad",
  },
  {
    preset: DEMO_FAMILY_PRESETS[2],
    label: "Dadi · Groceries",
    memberId: "dadi",
  },
];

const SPRING_PILL = { type: "spring" as const, stiffness: 460, damping: 34 };
const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface DigestResponse {
  scriptNative: string;
  scriptEnglish: string;
  audioDataUrl: string | null;
  productsUsed: SarvamProductTag[];
  error?: string;
}

interface LogApiResponse {
  entry: FamilyEntry;
  productsUsed: SarvamProductTag[];
  error?: string;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function FamilyPage() {
  const {
    language,
    familyEntries,
    addFamilyEntry,
    totalMonthlyLeaksInr,
    totalMoneyRescuedInr,
    openLeaksCount,
    warranties,
  } = useChupkeSe();

  // Weekly audio recap Strip state
  const [digestLangOverride, setDigestLangOverride] =
    useState<IndianLanguageCode | null>(null);
  const digestLang = digestLangOverride ?? language;
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);
  const [digestData, setDigestData] = useState<DigestResponse | null>(null);
  const [showScript, setShowScript] = useState(false);

  const digestAudioRef = useRef<HTMLAudioElement | null>(null);
  const [digestPlaying, setDigestPlaying] = useState(false);
  const [digestCurrent, setDigestCurrent] = useState(0);
  const [digestDuration, setDigestDuration] = useState(0);

  // Quick Log Card state
  const [selectedMemberId, setSelectedMemberId] = useState<string>("mom");
  const [spokenLang, setSpokenLang] = useState<IndianLanguageCode>("hi-IN");
  const [noteText, setNoteText] = useState("");
  const [logLoading, setLogLoading] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  // Feed filter state
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    const audio = digestAudioRef.current;
    if (!audio || !digestData?.audioDataUrl) return;
    audio.src = digestData.audioDataUrl;
    audio.load();

    const playPromise = audio.play();
    if (playPromise) {
      playPromise
        .then(() => setDigestPlaying(true))
        .catch(() => setDigestPlaying(false));
    }
  }, [digestData]);

  const toggleDigestPlay = useCallback(() => {
    const audio = digestAudioRef.current;
    if (!audio || !digestData?.audioDataUrl) return;
    if (audio.paused) {
      audio
        .play()
        .then(() => setDigestPlaying(true))
        .catch(() => setDigestPlaying(false));
    } else {
      audio.pause();
      setDigestPlaying(false);
    }
  }, [digestData]);

  const handleGenerateDigest = async () => {
    setDigestLoading(true);
    setDigestError(null);
    try {
      const response = await fetch("/api/family/digest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: digestLang,
          monthlyLeakInr: totalMonthlyLeaksInr,
          moneyRescuedInr: totalMoneyRescuedInr,
          openLeaksCount,
          recentFamilyEntries: familyEntries,
          upcomingWarranty: warranties[0]?.productName,
        }),
      });

      const data = (await response.json()) as DigestResponse;
      if (!response.ok || data.error) {
        throw new Error(data.error || "Could not generate weekly audio.");
      }

      setDigestPlaying(false);
      setDigestCurrent(0);
      setDigestDuration(0);
      setDigestData(data);
    } catch (err) {
      setDigestError(
        err instanceof Error ? err.message : "Could not generate weekly audio."
      );
    } finally {
      setDigestLoading(false);
    }
  };

  const selectedMember = useMemo(
    () =>
      MEMBER_PILLS.find((m) => m.id === selectedMemberId) ?? MEMBER_PILLS[0],
    [selectedMemberId]
  );

  const submitTextEntry = useCallback(
    async (opts?: {
      text?: string;
      memberName?: string;
      memberRole?: string;
      spokenLanguage?: IndianLanguageCode;
    }) => {
      const textToSend = (opts?.text ?? noteText).trim();
      if (!textToSend) {
        setLogError("Enter or dictate an expense first.");
        return;
      }

      setLogLoading(true);
      setLogError(null);
      setMicError(null);

      try {
        const response = await fetch("/api/family/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: textToSend,
            memberName: opts?.memberName ?? selectedMember.memberName,
            memberRole: opts?.memberRole ?? selectedMember.memberRole,
            spokenLanguage: opts?.spokenLanguage ?? spokenLang,
            targetLanguage: language,
          }),
        });

        const data = (await response.json()) as LogApiResponse;
        if (!response.ok || data.error || !data.entry) {
          throw new Error(data.error || "Failed to log entry.");
        }

        addFamilyEntry(data.entry);
        setNoteText("");
      } catch (err) {
        setLogError(
          err instanceof Error ? err.message : "Could not log entry."
        );
      } finally {
        setLogLoading(false);
      }
    },
    [noteText, selectedMember, spokenLang, language, addFamilyEntry]
  );

  const submitAudioBlob = useCallback(
    async (blob: Blob) => {
      setLogLoading(true);
      setLogError(null);
      try {
        const formData = new FormData();
        const ext = blob.type.includes("mp4") ? "m4a" : "webm";
        formData.append(
          "audio",
          new File([blob], `family-dictation.${ext}`, {
            type: blob.type || "audio/webm",
          })
        );
        formData.append("memberName", selectedMember.memberName);
        formData.append("memberRole", selectedMember.memberRole);
        formData.append("spokenLanguage", spokenLang);
        formData.append("targetLanguage", language);

        const response = await fetch("/api/family/log", {
          method: "POST",
          body: formData,
        });

        const data = (await response.json()) as LogApiResponse;
        if (!response.ok || data.error || !data.entry) {
          throw new Error(data.error || "Voice dictation failed.");
        }

        addFamilyEntry(data.entry);
      } catch (err) {
        setLogError(
          err instanceof Error ? err.message : "Voice dictation failed."
        );
      } finally {
        setLogLoading(false);
      }
    },
    [selectedMember, spokenLang, language, addFamilyEntry]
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
    setLogError(null);

    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicError("Mic unavailable in this browser. Type below instead.");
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
            void submitAudioBlob(blob);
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
      setMicError("Mic permission denied. Type below instead.");
      setIsRecording(false);
    }
  }, [submitAudioBlob]);

  const handleSampleClick = (item: (typeof QUICK_FAMILY_SAMPLES)[number]) => {
    setSelectedMemberId(item.memberId);
    setSpokenLang(item.preset.language);
    setNoteText(item.preset.text);
    void submitTextEntry({
      text: item.preset.text,
      memberName: item.preset.memberName,
      memberRole: item.preset.memberRole,
      spokenLanguage: item.preset.language,
    });
  };

  const flaggedCount = useMemo(
    () => familyEntries.filter((entry) => entry.flaggedAsLeak).length,
    [familyEntries]
  );

  const visibleEntries = useMemo(
    () =>
      feedFilter === "flagged"
        ? familyEntries.filter((entry) => entry.flaggedAsLeak)
        : familyEntries,
    [familyEntries, feedFilter]
  );

  const filterTabs: { id: FeedFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: familyEntries.length },
    { id: "flagged", label: "Flagged", count: flaggedCount },
  ];

  const digestProgressPct =
    digestDuration > 0
      ? Math.min(100, Math.round((digestCurrent / digestDuration) * 100))
      : 0;

  const whatsappShareUrl = useMemo(() => {
    if (!digestData) return "";
    const message = [
      "Rupiya Weekly Family Update",
      "",
      digestData.scriptNative.trim(),
      "",
      `Monthly leaks: ${formatINR(totalMonthlyLeaksInr)}/mo`,
      `Money rescued: ${formatINR(totalMoneyRescuedInr)}`,
    ].join("\n");
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }, [digestData, totalMonthlyLeaksInr, totalMoneyRescuedInr]);

  return (
    <AppShell title="Family ledger">
      <div className="family-layout">
        <div className="tool-stack">
          <section className="editorial-card entry-panel">
            <h2 className="section-title">Add an expense</h2>
            {/* Member Pills + Spoken Language */}
            <div className="member-options flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {MEMBER_PILLS.map((member) => {
                  const active = selectedMemberId === member.id;
                  return (
                    <motion.button
                      key={member.id}
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      aria-pressed={active}
                      onClick={() => setSelectedMemberId(member.id)}
                      className={`min-h-[34px] px-3.5 rounded-full text-[13px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                          : "bg-[var(--bg-surface-elevated)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {member.pillLabel}
                    </motion.button>
                  );
                })}
              </div>

              <select
                aria-label="Spoken language"
                value={spokenLang}
                onChange={(e) =>
                  setSpokenLang(e.target.value as IndianLanguageCode)
                }
                className="h-[34px] px-2.5 rounded-[8px] bg-[var(--bg-canvas)]/70 border border-[var(--border-hairline)] text-[12.5px] font-medium text-[var(--ink-primary)] focus:outline-none focus:border-[var(--border-strong)]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option
                    key={lang.code}
                    value={lang.code}
                    className="bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                  >
                    {lang.nativeName}
                  </option>
                ))}
              </select>
            </div>

            {/* Dictate + Single-line Input + Log */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitTextEntry();
              }}
              className="expense-form"
            >
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                disabled={logLoading}
                onClick={
                  isRecording ? stopRecording : () => void startRecording()
                }
                className={`relative h-11 px-3.5 rounded-[10px] text-[13px] font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${
                  isRecording
                    ? "bg-[var(--danger-bg)] border-[var(--danger)] text-[var(--danger)]"
                    : "bg-[var(--safe-bg)] border-[var(--safe-border)] text-[var(--safe)] hover:border-[var(--safe)]"
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" strokeWidth={2} />
                    <span className="tabular-nums">
                      {formatSeconds(recordSeconds)}
                    </span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" strokeWidth={1.8} />
                    <span>Dictate expense</span>
                  </>
                )}
              </motion.button>

              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                aria-label="Expense details"
                placeholder="Pharmacy bill ₹1,850..."
                className="flex-1 min-w-0 h-11 px-3.5 rounded-[10px] bg-[var(--bg-canvas)]/70 border border-[var(--border-hairline)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface-elevated)] text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />

              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                disabled={logLoading || !noteText.trim()}
                className="h-11 px-4 rounded-[10px] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-50 text-[var(--btn-primary-ink)] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                {logLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : (
                  <span>Log</span>
                )}
              </motion.button>
            </form>

            <p className="example-label">Try an example</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_FAMILY_SAMPLES.map((item) => (
                <motion.button
                  key={item.preset.id}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={logLoading}
                  onClick={() => handleSampleClick(item)}
                  className="h-8 px-3 rounded-full bg-[var(--bg-canvas)]/70 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {item.label}
                </motion.button>
              ))}
            </div>

            {(micError || logError) && (
              <div className="rounded-[9px] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3 py-2 text-[12.5px] text-[var(--danger)] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.7} />
                <span>{micError || logError}</span>
              </div>
            )}
          </section>

          {/* 1. Weekly Audio Strip */}
          <section className="forest-dark-card weekly space-y-4">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <Headphones
                  className="h-4 w-4 text-[var(--hero-muted)] shrink-0"
                  strokeWidth={1.8}
                />
                <span className="text-[15px] font-semibold text-[var(--hero-ink)]">
                  Weekly audio recap
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Weekly audio language"
                  value={digestLang}
                  onChange={(e) =>
                    setDigestLangOverride(e.target.value as IndianLanguageCode)
                  }
                  className="flex-1 min-w-0 min-h-[40px] sm:min-h-[38px] px-3 rounded-[9px] bg-black/25 border border-[var(--hero-border)] text-[13px] text-[var(--hero-ink)] focus:outline-none focus:border-[var(--hero-muted)]"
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

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={digestLoading}
                  onClick={() => void handleGenerateDigest()}
                  className="min-h-[40px] sm:min-h-[38px] px-4 rounded-[9px] bg-[var(--forest-sage)] hover:bg-[var(--hero-ink)] disabled:opacity-60 text-[var(--forest-obsidian)] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  {digestLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <span>Play recap</span>
                  )}
                </motion.button>
              </div>
            </div>

            {digestError && (
              <div className="rounded-[9px] bg-[var(--danger)]/20 border border-[var(--danger)]/40 px-3 py-2 text-[12.5px] text-[var(--hero-ink)] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.7} />
                <span>{digestError}</span>
              </div>
            )}

            <AnimatePresence>
              {digestData && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                  className="space-y-3 pt-3 border-t border-[var(--hero-border)]"
                >
                  <audio
                    ref={digestAudioRef}
                    preload="metadata"
                    onTimeUpdate={(e) =>
                      setDigestCurrent(e.currentTarget.currentTime)
                    }
                    onLoadedMetadata={(e) =>
                      setDigestDuration(e.currentTarget.duration || 0)
                    }
                    onEnded={() => setDigestPlaying(false)}
                    onPause={() => setDigestPlaying(false)}
                    onPlay={() => setDigestPlaying(true)}
                    className="hidden"
                  />

                  <div className="flex items-center gap-3">
                    {digestData.audioDataUrl && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.92 }}
                        onClick={toggleDigestPlay}
                        aria-label={digestPlaying ? "Pause audio" : "Play audio"}
                        className="h-9 w-9 rounded-full bg-[var(--forest-sage)] hover:bg-[var(--hero-ink)] text-[var(--forest-obsidian)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        {digestPlaying ? (
                          <Pause className="h-4 w-4" strokeWidth={2} />
                        ) : (
                          <Play
                            className="h-4 w-4 translate-x-[1px]"
                            strokeWidth={2}
                          />
                        )}
                      </motion.button>
                    )}

                    <div className="flex-1 h-1.5 rounded-full bg-black/30 overflow-hidden">
                      <div
                        className="h-full bg-[var(--forest-sage)] rounded-full transition-all"
                        style={{ width: `${digestProgressPct}%` }}
                      />
                    </div>

                    {digestDuration > 0 && (
                      <span className="text-[11.5px] tabular-nums text-[var(--hero-muted)] shrink-0">
                        {formatSeconds(digestCurrent)} /{" "}
                        {formatSeconds(digestDuration)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowScript((prev) => !prev)}
                      className="text-[12px] text-[var(--hero-muted)] hover:text-[var(--hero-ink)] cursor-pointer transition-colors"
                    >
                      {showScript ? "Hide script" : "Script"}
                    </button>

                    <a
                      href={whatsappShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[32px] px-3 rounded-full bg-[var(--forest-moss)] hover:bg-[var(--forest-sage)] text-[var(--hero-ink)] hover:text-[var(--forest-obsidian)] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <Share2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                      <span>WhatsApp</span>
                    </a>
                  </div>

                  <AnimatePresence>
                    {showScript && (
                      <motion.p
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18 }}
                        className="text-[13.5px] leading-relaxed text-[var(--hero-ink)]/90"
                      >
                        {digestData.scriptNative}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

        </div>
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">
              Activity
            </h2>

            <div
              role="tablist"
              aria-label="Filter family feed"
              className="inline-flex items-center rounded-[9px] bg-[var(--bg-well)] p-0.5 border border-[var(--border-hairline)]"
            >
              {filterTabs.map((tab) => {
                const active = feedFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFeedFilter(tab.id)}
                    className={`relative px-2.5 py-1 rounded-[7px] text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "text-[var(--ink-primary)] font-semibold"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="family-filter-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-[7px] bg-[var(--bg-surface-elevated)] shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                    <span className="relative z-10 tabular-nums text-[11px] text-[var(--ink-muted)]">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {visibleEntries.length === 0 ? (
            <div className="editorial-card px-4 py-6 text-center text-[13px] text-[var(--ink-muted)]">
              {feedFilter === "flagged"
                ? "No flagged family expenses."
                : "No family expenses logged yet."}
            </div>
          ) : (
            <ul className="editorial-card divide-y divide-[var(--border-hairline)] overflow-hidden">
              <AnimatePresence initial={false}>
                {visibleEntries.map((entry) => {
                  const riskPct = Math.round(entry.prismRiskProb * 100);
                  const summary = entry.translatedSummary || entry.englishSummary;

                  return (
                    <motion.li
                      key={entry.id}
                      layout="position"
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                      className="family-entry"
                    >
                      {/* Line 1: Member + Amount */}
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[16px] font-semibold text-[var(--ink-primary)]">
                          {entry.memberName}
                        </span>
                        <span className="text-[14.5px] tabular-nums font-semibold text-[var(--ink-primary)] shrink-0">
                          {formatINR(entry.amountInr)}
                        </span>
                      </div>

                      <p>{summary}</p>
                      <details className={entry.flaggedAsLeak ? "flagged" : ""}>
                        <summary>{entry.flaggedAsLeak ? "Review this expense" : "Original entry"}</summary>
                        {entry.leakNote && <p>{entry.leakNote}</p>}
                        {entry.flaggedAsLeak && <p>Estimated risk {riskPct}%</p>}
                        <blockquote lang={entry.spokenLanguage}>{entry.rawTranscript}</blockquote>
                      </details>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
