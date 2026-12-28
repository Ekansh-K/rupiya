"use client";

import React, { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Headphones,
  Loader2,
  Mic,
  Pause,
  Play,
  Share2,
  Square,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LiftText } from "@/components/LiftText";
import { useChupkeSe } from "@/lib/store";
import { formatINR } from "@/lib/finance";
import {
  SUPPORTED_LANGUAGES,
  type FamilyEntry,
  type IndianLanguageCode,
  type SarvamProductTag,
} from "@/types/chupkese";

type FeedFilter = "all" | "flagged";
const ANDROID = process.env.NEXT_PUBLIC_RUPIYA_ANDROID === "1";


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
    profile, updateProfile,
    language,
    familyEntries,
    addFamilyEntry,
    removeFamilyEntry,
    totalMonthlyLeaksInr,
    totalMoneyRescuedInr,
    openLeaksCount,
    warranties,
  } = useChupkeSe();

  // Weekly Audio Strip state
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

  // Add Expense Card state
  const [selectedMemberId, setSelectedMemberId] = useState("self");
  const [newMember, setNewMember] = useState<string | null>(null);
  const members = useMemo(() => [
    { id: "self", memberName: "Self", memberRole: "Self" },
    ...(profile.familyMembers ?? []).map(name => ({ id: name, memberName: name, memberRole: "Family" })),
  ], [profile.familyMembers]);
  const [spokenLang, setSpokenLang] = useState<IndianLanguageCode>(ANDROID ? language : "hi-IN");
  const [noteText, setNoteText] = useState("");
  const [logLoading, setLogLoading] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const expenseCard = useRef<HTMLElement>(null);
  const [receipt, setReceipt] = useState<FamilyEntry | null>(null);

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

  const languageLabelByCode = useMemo(
    () =>
      new Map<IndianLanguageCode, string>(
        SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang.nativeName])
      ),
    []
  );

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

  const selectedMember = members.find(m => m.id === selectedMemberId) ?? members[0];

  const submitTextEntry = useCallback(
    async (opts?: {
      text?: string;
      memberName?: string;
      memberRole?: string;
      spokenLanguage?: IndianLanguageCode;
      expectedAmount?: number;
    }) => {
      const textToSend = (opts?.text ?? noteText).trim();
      if (textToSend.length > 1200) {
        setLogError("Shorten your expense to 1,200 characters.");
        return;
      }
      if (!textToSend) {
        setLogError("Enter or dictate an expense first.");
        return;
      }

      setLogLoading(true);
      setReceipt(null);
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

        if (
          !(data.entry.amountInr > 0) ||
          (opts?.expectedAmount !== undefined && data.entry.amountInr !== opts.expectedAmount)
        ) {
          setLogError("Check the amount and tap Log expense. Nothing was saved.");
          return;
        }
        addFamilyEntry(data.entry);
        setReceipt(data.entry);
        setFeedFilter("all");
        setNoteText("");
      } catch (err) {
        setLogError(
          err instanceof TypeError ? "Couldn’t connect. Your note is here. Try again when online."
            : err instanceof Error ? err.message : "Could not log entry."
        );
      } finally {
        setLogLoading(false);
      }
    },
    [noteText, selectedMember, spokenLang, language, addFamilyEntry]
  );

  const acceptSpeech = useEffectEvent((text: string, spokenLanguage?: IndianLanguageCode) => {
    // Only a single unambiguous amount that agrees with the server can be saved hands-free.
    const amounts = text.replace(/(\d),(?=\d{2,3}\b)/g, "$1").match(/\d+(?:\.\d+)?/g);
    const amount = Number(amounts?.[0]);
    const purchase = /₹|\b(?:rs|inr|rupees?|spent|paid|bought)\b|रुप[यए]|खर्च/i.test(text);
    if (
      logLoading || !purchase || amounts?.length !== 1 ||
      !Number.isSafeInteger(amount) || amount <= 0 ||
      /\b(?:cancel|undo|don['’]t|didn['’]t|not|should|would|might|refund|received)\b/i.test(text)
    ) {
      setLogError("Check the expense and amount before saving.");
      return;
    }
    void submitTextEntry({
      text, memberName: "Self", memberRole: "Self", spokenLanguage, expectedAmount: amount,
    });
  });

  useEffect(() => {
    function readVoiceDraft() {
      const params = new URLSearchParams(window.location.hash.slice(1));
      if (!params.has("expense")) return;
      window.history.replaceState(null, "", location.pathname + location.search);
      const code = params.get("lang");
      const spoken = SUPPORTED_LANGUAGES.find(
        (lang) => lang.code === (code === "or" ? "od-IN" : code + "-IN")
      );
      setSelectedMemberId("self");
      if (spoken) setSpokenLang(spoken.code);
      const text = params.get("expense")?.trim() ?? "";
      setNoteText(text);
      setReceipt(null);
      setLogError(null);
      expenseCard.current?.scrollIntoView({ block: "center" });
      if (ANDROID && params.get("spoken") === "1" && text) {
        acceptSpeech(text, spoken?.code);
      }
    }

    const frame = requestAnimationFrame(readVoiceDraft);
    window.addEventListener("hashchange", readVoiceDraft);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", readVoiceDraft);
    };
  }, []);

  const submitAudioBlob = useCallback(
    async (blob: Blob) => {
      setLogLoading(true);
      setReceipt(null);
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

        if (!(data.entry.amountInr > 0)) {
          setNoteText(data.entry.rawTranscript);
          setLogError("Add the amount before saving.");
          return;
        }
        addFamilyEntry(data.entry);
        setReceipt(data.entry);
        setFeedFilter("all");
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
    } catch (error) {
      mediaStreamRef.current?.getTracks().forEach(track => track.stop());
      setMicError(error instanceof DOMException && error.name === "NotAllowedError"
        ? "Tap the mic to retry. If there’s no prompt, allow Microphone in app settings."
        : "Couldn’t start recording. Close other apps using the mic and try again.");
      setIsRecording(false);
    }
  }, [submitAudioBlob]);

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
    <AppShell title="Family">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Add an expense FIRST + Weekly audio recap below */}
        <div className="lg:col-span-5 space-y-5">
          {/* 1. Add an expense Card */}
          <section ref={expenseCard} className="editorial-card p-4 sm:p-5 space-y-3.5">
            {receipt && (
              <div role="status" className="flex items-center gap-3 rounded-xl border border-[var(--safe-border)] bg-[var(--safe-bg)] p-3 text-[var(--safe)]">
                <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1 text-[13px]">
                  <strong className="block text-[15px]">{formatINR(receipt.amountInr)} logged</strong>
                  <p className="break-words">{receipt.rawTranscript || receipt.englishSummary}</p>
                </div>
                <button type="button" className="min-h-11 px-1 text-sm font-semibold underline underline-offset-4"
                  onClick={() => {
                    removeFamilyEntry(receipt.id);
                    setNoteText(receipt.rawTranscript);
                    setReceipt(null);
                  }}>Undo</button>
              </div>
            )}
            <div className="text-[11px] uppercase tracking-[0.08em] font-semibold text-[var(--ink-muted)]">
              Add an expense
            </div>

            {/* Member Pills + Spoken Language */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {members.map((member) => {
                  const active = selectedMemberId === member.id;
                  return (
                    <motion.button
                      key={member.id}
                      type="button"
                      aria-pressed={active}
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setSelectedMemberId(member.id)}
                      className={`min-h-[34px] px-3 rounded-full text-[12.5px] font-medium border cursor-pointer ${
                        active
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                          : "btn-lift btn-lift-surface bg-[var(--bg-surface-elevated)] text-[var(--ink-secondary)] border-[var(--border-hairline)]"
                      }`}
                    >
                      <span>{member.memberName}</span>
                    </motion.button>
                  );
                })}
                <button type="button" className="rounded-full border border-[var(--border-hairline)] px-3 text-sm" onClick={() => setNewMember("")}>+ Add member</button>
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

            {newMember !== null && (
              <form className="flex gap-3 text-sm" onSubmit={event => {
                event.preventDefault();
                const name = newMember.trim();
                if (!name || members.some(m => m.memberName.toLowerCase() === name.toLowerCase())) return;
                updateProfile({ familyMembers: [...(profile.familyMembers ?? []), name] });
                setSelectedMemberId(name);
                setNewMember(null);
              }}>
                <input autoFocus aria-label="Member name" placeholder="Member name" maxLength={40}
                  className="min-w-0 flex-1 rounded-lg bg-[var(--bg-well)] p-3" value={newMember}
                  onChange={event => setNewMember(event.target.value)} />
                <button disabled={!newMember.trim() || members.some(m => m.memberName.toLowerCase() === newMember.trim().toLowerCase())} className="disabled:opacity-40">Add</button>
                <button type="button" onClick={() => setNewMember(null)}>Cancel</button>
              </form>
            )}
            {/* Text Input + Dictate & Log Actions */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitTextEntry();
              }}
              className="space-y-2.5"
            >
              <input
                type="text"
                value={noteText}
                aria-label="Expense description"
                disabled={logLoading}
                onChange={(e) => {
                  setReceipt(null);
                  setNoteText(e.target.value);
                  setLogError(null);
                }}
                placeholder="Pharmacy bill ₹1,850..."
                className="w-full h-11 px-3.5 rounded-[10px] bg-[var(--bg-canvas)]/70 border border-[var(--border-hairline)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface-elevated)] text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />

              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  disabled={logLoading}
                  onClick={
                    isRecording ? stopRecording : () => void startRecording()
                  }
                  className={`relative h-10 px-3.5 rounded-[10px] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 border cursor-pointer disabled:opacity-50 shrink-0 ${
                    isRecording
                      ? "bg-[var(--danger-bg)] border-[var(--danger)] text-[var(--danger)]"
                      : "btn-lift btn-lift-safe bg-[var(--safe-bg)] border-[var(--safe-border)] text-[var(--safe)]"
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square
                        className="h-3.5 w-3.5 fill-current"
                        strokeWidth={2}
                      />
                      <span className="tabular-nums">
                        {formatSeconds(recordSeconds)}
                      </span>
                    </>
                  ) : (
                    <LiftText>
                      <Mic className="h-4 w-4" strokeWidth={1.8} />
                      <span>Dictate</span>
                    </LiftText>
                  )}
                </motion.button>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.96 }}
                  disabled={logLoading || !noteText.trim()}
                  className="btn-lift btn-lift-primary flex-1 h-10 px-4 rounded-[10px] bg-[var(--btn-primary-bg)] disabled:opacity-50 text-[var(--btn-primary-ink)] text-[13px] font-medium inline-flex items-center justify-center cursor-pointer"
                >
                  {logLoading ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" strokeWidth={2} />Saving…</>
                  ) : (
                    <LiftText>Log expense</LiftText>
                  )}
                </motion.button>
              </div>
            </form>


            {(micError || logError) && (
              <div className="rounded-[9px] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3 py-2 text-[12.5px] text-[var(--danger)] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.7} />
                <span>{micError || logError}</span>
              </div>
            )}
          </section>

          {/* 2. Weekly audio recap (Dark Card with Banknote ₹ Engraving) */}
          <section className="forest-dark-card p-4 sm:p-5 space-y-3.5">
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
                className="flex-1 min-w-0 min-h-[40px] px-3 rounded-[9px] bg-black/25 border border-[var(--hero-border)] text-[13px] text-[var(--hero-ink)] focus:outline-none focus:border-[var(--hero-muted)]"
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
                className="btn-lift btn-lift-hero-solid min-h-[40px] px-4 rounded-[9px] bg-[var(--hero-ink)] disabled:opacity-60 text-[var(--hero-to)] text-[13px] font-semibold inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                {digestLoading ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                    <span>Generating...</span>
                  </span>
                ) : (
                  <LiftText>Generate &amp; Play</LiftText>
                )}
              </motion.button>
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
                        aria-label={
                          digestPlaying ? "Pause audio" : "Play audio"
                        }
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
                      className="btn-lift btn-lift-hero-ghost min-h-[32px] px-3 rounded-full bg-white/10 border border-[var(--hero-border)] text-[var(--hero-ink)] text-[12px] font-semibold inline-flex items-center shrink-0"
                    >
                      <LiftText>
                        <Share2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                        <span>WhatsApp</span>
                      </LiftText>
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

        {/* Right Column: Activity Feed with Expandable Regional Transcripts */}
        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[13px] uppercase tracking-[0.08em] font-semibold text-[var(--ink-muted)]">
              Activity Feed
            </h2>

            <div
              role="tablist"
              aria-label="Filter family activity feed"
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
            <div className="editorial-card px-4 py-8 text-center text-[13px] text-[var(--ink-muted)]">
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
                  const spokenLabel =
                    languageLabelByCode.get(entry.spokenLanguage) ??
                    entry.spokenLanguage;
                  const originalTranscript =
                    entry.cleanedDictation?.trim() ||
                    entry.rawTranscript?.trim() ||
                    "";

                  return (
                    <motion.li
                      key={entry.id}
                      layout="position"
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                      className="px-4 sm:px-5 py-4 space-y-2.5"
                    >
                      {/* Top Row: Member + Spoken Language + Amount */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                            {entry.memberName}
                          </span>
                          <span className="shrink-0 px-2 py-0.5 rounded-full bg-[var(--bg-well)] border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--ink-secondary)]">
                            {spokenLabel}
                          </span>
                        </div>
                        <span className="text-[14.5px] tabular-nums font-semibold text-[var(--ink-primary)] shrink-0">
                          {formatINR(entry.amountInr)}
                        </span>
                      </div>

                      {/* Full Clean Translated / English Summary */}
                      <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                        {summary}
                      </p>

                      {/* Expandable Original Regional Transcript & Flag Reason */}
                      {entry.flaggedAsLeak ? (
                        <details className="group rounded-[10px] bg-[var(--warn-bg)] border border-[var(--warn-border)] overflow-hidden">
                          <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer px-3 py-2 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[var(--warn)] select-none">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <AlertTriangle
                                className="h-3.5 w-3.5 shrink-0"
                                strokeWidth={1.9}
                              />
                              <span>Review this expense</span>
                            </span>
                            <ChevronDown
                              className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-open:rotate-180"
                              strokeWidth={2}
                            />
                          </summary>

                          <div className="px-3 pb-3 pt-2 border-t border-[var(--warn-border)]/75 space-y-2">
                            {entry.leakNote && (
                              <p className="text-[12.5px] leading-relaxed text-[var(--ink-primary)]">
                                {entry.leakNote}
                              </p>
                            )}
                            <div className="text-[11.5px] font-semibold tabular-nums text-[var(--warn)]">
                              Estimated risk {riskPct}%
                            </div>
                            {originalTranscript && (
                              <blockquote className="border-l-2 border-[var(--warn)]/65 pl-3 text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
                                {originalTranscript}
                              </blockquote>
                            )}
                          </div>
                        </details>
                      ) : originalTranscript ? (
                        <details className="group rounded-[9px] bg-[var(--bg-well)]/55 border border-[var(--border-hairline)] overflow-hidden">
                          <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer px-3 py-1.5 flex items-center justify-between gap-2 text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors select-none">
                            <span>Original entry</span>
                            <ChevronDown
                              className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-open:rotate-180"
                              strokeWidth={1.8}
                            />
                          </summary>

                          <div className="px-3 pb-2.5 pt-2 border-t border-[var(--border-hairline)]/75">
                            <blockquote className="border-l-2 border-[var(--border-strong)] pl-3 text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
                              {originalTranscript}
                            </blockquote>
                          </div>
                        </details>
                      ) : null}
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
