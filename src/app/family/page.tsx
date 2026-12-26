"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileAudio,
  Headphones,
  Languages,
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
  Users,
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

interface MemberPreset {
  id: string;
  pillLabel: string;
  memberName: string;
  memberRole: string;
}

const MEMBER_PILLS: MemberPreset[] = [
  { id: "mom", pillLabel: "Mom", memberName: "Sunita Devi", memberRole: "Mother (Maa)" },
  { id: "dad", pillLabel: "Dad", memberName: "Subramanian", memberRole: "Father (Appa)" },
  { id: "dadi", pillLabel: "Dadi", memberName: "Kamala Dadi", memberRole: "Grandmother" },
  { id: "flatmate", pillLabel: "Flatmate", memberName: "Rohan", memberRole: "Flatmate" },
  { id: "self", pillLabel: "Self", memberName: "Arjun", memberRole: "Self" },
];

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

function getLangMeta(code: IndianLanguageCode) {
  return (
    SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0]
  );
}

function formatShortDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "";
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return `${Number(match[3])} ${months[monthIdx]}`;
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

  // Top Card: Sunday Audio Digest state
  const [digestLangOverride, setDigestLangOverride] =
    useState<IndianLanguageCode | null>(null);
  const digestLang = digestLangOverride ?? language;
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);
  const [digestData, setDigestData] = useState<DigestResponse | null>(null);

  const digestAudioRef = useRef<HTMLAudioElement | null>(null);
  const [digestPlaying, setDigestPlaying] = useState(false);
  const [digestCurrent, setDigestCurrent] = useState(0);
  const [digestDuration, setDigestDuration] = useState(0);
  const [digestAutoplayBlocked, setDigestAutoplayBlocked] = useState(false);

  // Left Column: Zero-Effort Voice Dictation Logger state
  const [selectedMemberId, setSelectedMemberId] = useState<string>("mom");
  const [spokenLang, setSpokenLang] = useState<IndianLanguageCode>("hi-IN");
  const [noteText, setNoteText] = useState("");
  const [logLoading, setLogLoading] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const [lastLoggedProducts, setLastLoggedProducts] = useState<
    SarvamProductTag[]
  >([]);
  const [lastLoggedId, setLastLoggedId] = useState<string | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Right Column: Feed filter
  const [feedFilter, setFeedFilter] = useState<"all" | "flagged">("all");

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Load audio when digestData updates
  useEffect(() => {
    const audio = digestAudioRef.current;
    if (!audio || !digestData?.audioDataUrl) return;
    audio.src = digestData.audioDataUrl;
    audio.load();

    const playPromise = audio.play();
    if (playPromise) {
      playPromise
        .then(() => {
          setDigestPlaying(true);
          setDigestAutoplayBlocked(false);
        })
        .catch(() => {
          setDigestPlaying(false);
          setDigestAutoplayBlocked(true);
        });
    }
  }, [digestData]);

  const toggleDigestPlay = useCallback(() => {
    const audio = digestAudioRef.current;
    if (!audio || !digestData?.audioDataUrl) return;
    if (audio.paused) {
      audio
        .play()
        .then(() => {
          setDigestPlaying(true);
          setDigestAutoplayBlocked(false);
        })
        .catch(() => setDigestPlaying(false));
    } else {
      audio.pause();
      setDigestPlaying(false);
    }
  }, [digestData]);

  const replayDigest = useCallback(() => {
    const audio = digestAudioRef.current;
    if (!audio || !digestData?.audioDataUrl) return;
    audio.currentTime = 0;
    audio
      .play()
      .then(() => {
        setDigestPlaying(true);
        setDigestAutoplayBlocked(false);
      })
      .catch(() => setDigestPlaying(false));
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
        throw new Error(data.error || "Could not generate weekly audio digest.");
      }

      setDigestPlaying(false);
      setDigestCurrent(0);
      setDigestDuration(0);
      setDigestAutoplayBlocked(false);
      setDigestData(data);
    } catch (err) {
      setDigestError(
        err instanceof Error
          ? err.message
          : "Failed to generate Sunday audio briefing."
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
        setLogError("Speak a voice note or enter an expense description first.");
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
          throw new Error(data.error || "Failed to log family entry.");
        }

        addFamilyEntry(data.entry);
        setLastLoggedProducts(data.productsUsed ?? []);
        setLastLoggedId(data.entry.id);
        setNoteText("");
      } catch (err) {
        setLogError(
          err instanceof Error
            ? err.message
            : "Could not audit and log this family entry."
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
          throw new Error(data.error || "Failed to transcribe voice note.");
        }

        addFamilyEntry(data.entry);
        setLastLoggedProducts(data.productsUsed ?? []);
        setLastLoggedId(data.entry.id);
      } catch (err) {
        setLogError(
          err instanceof Error
            ? err.message
            : "Voice dictation failed. Please try again or type below."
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
      setMicError(
        "Browser microphone recording is unavailable. Use the text input or 1-click presets below."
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
      setMicError(
        "Microphone permission was denied. Enable mic access or type the family expense below."
      );
      setIsRecording(false);
    }
  }, [submitAudioBlob]);

  const handleFamilyPreset = (preset: (typeof DEMO_FAMILY_PRESETS)[number]) => {
    setSpokenLang(preset.language);
    setNoteText(preset.text);
    if (preset.id.includes("mom")) setSelectedMemberId("mom");
    else if (preset.id.includes("dad")) setSelectedMemberId("dad");
    else if (preset.id.includes("aaji")) setSelectedMemberId("dadi");

    void submitTextEntry({
      text: preset.text,
      memberName: preset.memberName,
      memberRole: preset.memberRole,
      spokenLanguage: preset.language,
    });
  };

  const flaggedCount = useMemo(
    () => familyEntries.filter((e) => e.flaggedAsLeak).length,
    [familyEntries]
  );

  const totalFamilySpend = useMemo(
    () => familyEntries.reduce((sum, e) => sum + (e.amountInr || 0), 0),
    [familyEntries]
  );

  const visibleEntries = useMemo(
    () =>
      feedFilter === "flagged"
        ? familyEntries.filter((e) => e.flaggedAsLeak)
        : familyEntries,
    [familyEntries, feedFilter]
  );

  const digestProgressPct =
    digestDuration > 0
      ? Math.min(100, Math.round((digestCurrent / digestDuration) * 100))
      : 0;

  const dashboardLangMeta = getLangMeta(language);

  return (
    <AppShell
      title="Ghar Ka Khata"
      subtitle="Zero-effort family voice ledger in 11 Indian languages + weekly audio digest"
    >
      <div className="space-y-6">
        {/* 1. Top Feature Card: Sunday 45-Second Family Audio Briefing */}
        <section
          aria-label="Sunday 45-Second Family Audio Briefing"
          className="editorial-card overflow-hidden"
        >
          <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E6E3DC] bg-[#FAF9F6]/60">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#F0F2FB] border border-[#D4DBF5] text-[#2E3A8C] text-[11px] font-semibold">
                  <Headphones className="h-3 w-3" strokeWidth={1.75} />
                  <span>Bulbul v4 Flash + Mayura</span>
                </span>
                <span className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
                  45-Second Mother-Tongue Briefing
                </span>
              </div>
              <h2 className="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#141413]">
                Sunday Family Audio Digest
              </h2>
              <p className="text-[12.5px] text-[#56534D]">
                Generate a warm weekly money briefing for Mom or Dad in their
                preferred language — covering rescued cash, open leaks, and
                warranty deadlines.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <Languages
                  className="h-4 w-4 text-[#56534D] shrink-0"
                  strokeWidth={1.5}
                />
                <select
                  aria-label="Select Sunday digest language"
                  value={digestLang}
                  onChange={(e) =>
                    setDigestLangOverride(e.target.value as IndianLanguageCode)
                  }
                  className="h-9 px-2.5 rounded-[8px] bg-white border border-[#E6E3DC] hover:border-[#D3CFC5] text-[13px] font-medium text-[#141413] focus:outline-none focus:border-[#141413]"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} · {lang.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={digestLoading}
                onClick={() => void handleGenerateDigest()}
                className="h-9 px-4 rounded-[8px] bg-[#141413] hover:bg-[#2A2927] disabled:opacity-60 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {digestLoading ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      strokeWidth={1.75}
                    />
                    <span>Generating Briefing...</span>
                  </>
                ) : (
                  <>
                    <FileAudio className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Generate Weekly Audio Digest</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Live Digest Context Strip */}
          <div className="px-4 sm:px-5 py-2.5 bg-white border-b border-[#E6E3DC] flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-[#56534D]">
            <span>
              Rescued:{" "}
              <strong className="font-mono tabular-nums text-[#0E7A5F]">
                {formatINR(totalMoneyRescuedInr)}
              </strong>
            </span>
            <span>
              Monthly Leaks:{" "}
              <strong className="font-mono tabular-nums text-[#C43B2B]">
                {formatINR(totalMonthlyLeaksInr)}/mo
              </strong>{" "}
              <span className="font-mono tabular-nums text-[#8A867D]">
                ({openLeaksCount} open)
              </span>
            </span>
            <span>
              Household Notes:{" "}
              <strong className="font-mono tabular-nums text-[#141413]">
                {familyEntries.length}
              </strong>
            </span>
            {warranties[0] && (
              <span className="truncate">
                Return Alert:{" "}
                <strong className="font-medium text-[#141413]">
                  {warranties[0].productName}
                </strong>
              </span>
            )}
          </div>

          {digestError && (
            <div className="m-4 rounded-[8px] bg-[#FDF2F0] border border-[#F5D0CA] px-3.5 py-2.5 text-[12.5px] text-[#C43B2B] flex items-start gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5"
                strokeWidth={1.5}
              />
              <span>{digestError}</span>
            </div>
          )}

          {/* Generated Audio Digest Output */}
          {digestData && (
            <div className="p-4 sm:p-5 space-y-4 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-[0.08em] font-semibold text-[#8A867D]">
                  Weekly Digest in {getLangMeta(digestLang).nativeName} (
                  {getLangMeta(digestLang).name})
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {digestData.productsUsed.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC] font-mono text-[11px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-[15px] leading-[1.65] text-[#141413] font-medium">
                  {digestData.scriptNative}
                </p>
                {digestData.scriptEnglish &&
                  digestData.scriptEnglish.trim() !==
                    digestData.scriptNative.trim() && (
                    <p className="text-[12.5px] leading-relaxed text-[#56534D] pt-2 border-t border-[#E6E3DC]">
                      {digestData.scriptEnglish}
                    </p>
                  )}
              </div>

              {/* Custom Play/Pause Audio Bar */}
              <div className="rounded-[9px] bg-[#F3F1EC] border border-[#E6E3DC] px-3.5 py-2.5">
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

                {digestData.audioDataUrl ? (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleDigestPlay}
                      aria-label={
                        digestPlaying
                          ? "Pause weekly digest"
                          : "Play weekly digest"
                      }
                      className="h-9 w-9 rounded-full bg-[#141413] hover:bg-[#2A2927] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      {digestPlaying ? (
                        <Pause className="h-4 w-4" strokeWidth={1.75} />
                      ) : (
                        <Play
                          className="h-4 w-4 translate-x-[1px]"
                          strokeWidth={1.75}
                        />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-medium text-[#141413] truncate">
                          {digestPlaying
                            ? "Playing Sunday Briefing via Bulbul v4 Flash..."
                            : digestAutoplayBlocked
                              ? "Tap Play to listen to your weekly audio briefing"
                              : "Ready to play Sunday Family Audio Briefing"}
                        </span>
                        <span className="font-mono tabular-nums text-[#56534D] shrink-0">
                          {formatSeconds(digestCurrent)} /{" "}
                          {digestDuration > 0
                            ? formatSeconds(digestDuration)
                            : "--:--"}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#E6E3DC] overflow-hidden">
                        <div
                          className="h-full bg-[#141413] rounded-full transition-all"
                          style={{ width: `${digestProgressPct}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={replayDigest}
                      aria-label="Replay weekly digest"
                      className="h-8 w-8 rounded-[7px] bg-white border border-[#E6E3DC] hover:border-[#D3CFC5] text-[#56534D] hover:text-[#141413] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                ) : (
                  <p className="text-[12px] text-[#8A867D]">
                    Briefing script generated (audio synthesis unavailable for
                    this run).
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        {/* 2. Two-Column Split: Left Dictation Logger + Right Cross-Language Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Zero-Effort Voice Dictation Logger (Sarvam Dictate) */}
          <section className="lg:col-span-5 editorial-card p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#141413]">
                  Zero-Effort Voice Logger
                </h2>
                <span className="px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] text-[#56534D] border border-[#E6E3DC] font-mono text-[11px]">
                  Sarvam Dictate
                </span>
              </div>
              <p className="text-[12.5px] text-[#56534D]">
                Family members speak naturally; Dictate cleans Indian filler
                words, Prism flags overcharges, and Mayura translates to your
                dashboard language.
              </p>
            </div>

            {/* Member Pills */}
            <div className="space-y-1.5">
              <div className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
                Who is speaking?
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MEMBER_PILLS.map((member) => {
                  const active = selectedMemberId === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedMemberId(member.id)}
                      className={`h-8 px-3 rounded-[7px] text-[12.5px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#141413] text-white border-[#141413]"
                          : "bg-white text-[#56534D] border-[#E6E3DC] hover:border-[#D3CFC5] hover:text-[#141413]"
                      }`}
                    >
                      {member.pillLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Spoken Language Dropdown */}
            <div className="space-y-1.5">
              <label
                htmlFor="family-spoken-lang"
                className="block text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]"
              >
                Spoken Language
              </label>
              <select
                id="family-spoken-lang"
                value={spokenLang}
                onChange={(e) =>
                  setSpokenLang(e.target.value as IndianLanguageCode)
                }
                className="w-full h-9 px-3 rounded-[8px] bg-[#FAF9F6] border border-[#E6E3DC] hover:border-[#D3CFC5] text-[13px] font-medium text-[#141413] focus:outline-none focus:border-[#141413]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeName} · {lang.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Tactile Record Voice Note Button */}
            <button
              type="button"
              disabled={logLoading}
              onClick={isRecording ? stopRecording : () => void startRecording()}
              className={`w-full rounded-[10px] border px-4 py-3.5 flex items-center gap-3.5 transition-all cursor-pointer disabled:opacity-60 ${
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
                  <span className="text-[13.5px] font-semibold">
                    {isRecording
                      ? "Tap to Stop & Audit Note"
                      : "Record Voice Note (Sarvam Dictate)"}
                  </span>
                </div>
                <p className="text-[12px] text-[#56534D] mt-0.5">
                  {isRecording ? (
                    <span className="font-mono tabular-nums font-medium text-[#C43B2B]">
                      Recording {formatSeconds(recordSeconds)} ·{" "}
                      {selectedMember.memberName}
                    </span>
                  ) : (
                    `Logging as ${selectedMember.memberName} (${getLangMeta(spokenLang).nativeName})`
                  )}
                </p>
              </div>
            </button>

            {/* Text Input Fallback */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitTextEntry();
              }}
              className="rounded-[10px] bg-[#FAF9F6] border border-[#E6E3DC] p-3 space-y-2.5"
            >
              <textarea
                rows={3}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Or type a household bill / cash spend in any Indian language..."
                className="w-full resize-none bg-transparent text-[13px] text-[#141413] placeholder:text-[#8A867D] focus:outline-none leading-relaxed"
              />
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6E3DC]">
                <span className="text-[11.5px] text-[#8A867D]">
                  Translates to {dashboardLangMeta.nativeName}
                </span>
                <button
                  type="submit"
                  disabled={logLoading || !noteText.trim()}
                  className="h-9 px-3.5 rounded-[8px] bg-[#141413] hover:bg-[#2A2927] disabled:opacity-50 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {logLoading ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        strokeWidth={1.75}
                      />
                      <span>Auditing...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Log &amp; Audit Entry</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {micError && (
              <div className="rounded-[8px] bg-[#FEF7EC] border border-[#F5DEC0] px-3 py-2 text-[12px] text-[#B5670E] flex items-start gap-2">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 mt-0.5"
                  strokeWidth={1.5}
                />
                <span>{micError}</span>
              </div>
            )}

            {logError && (
              <div className="rounded-[8px] bg-[#FDF2F0] border border-[#F5D0CA] px-3 py-2 text-[12px] text-[#C43B2B] flex items-start gap-2">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 mt-0.5"
                  strokeWidth={1.5}
                />
                <span>{logError}</span>
              </div>
            )}

            {lastLoggedProducts.length > 0 && !logLoading && (
              <div className="rounded-[8px] bg-[#EEF8F4] border border-[#C4E7DB] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#0E7A5F]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Entry logged &amp; audited by Prism</span>
                </span>
                <div className="flex flex-wrap gap-1">
                  {lastLoggedProducts.map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded-[4px] bg-white/90 border border-[#C4E7DB] font-mono text-[10.5px] text-[#0E7A5F]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 4 One-Click Family Presets */}
            <div className="pt-3 border-t border-[#E6E3DC] space-y-2">
              <div className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
                One-Click Family Voice Presets
              </div>
              <div className="space-y-2">
                {DEMO_FAMILY_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={logLoading}
                    onClick={() => handleFamilyPreset(preset)}
                    className="w-full text-left rounded-[9px] bg-white border border-[#E6E3DC] hover:border-[#141413] hover:bg-[#FAF9F6] p-3 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#141413]">
                        <Sparkles
                          className="h-3.5 w-3.5 text-[#2E3A8C] shrink-0"
                          strokeWidth={1.5}
                        />
                        <span>{preset.label}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[12px] font-medium text-[#56534D]">
                        {formatINR(preset.estimatedAmountInr)}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#8A867D] mt-1 leading-snug">
                      {preset.hint}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Right Column: Cross-Language Household Feed */}
          <section className="lg:col-span-7 space-y-3.5">
            <div className="editorial-card px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 text-[#141413]" strokeWidth={1.5} />
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#141413] leading-tight">
                    Cross-Language Household Feed
                  </h2>
                  <p className="text-[12px] text-[#8A867D] mt-0.5">
                    Logged total:{" "}
                    <span className="font-mono tabular-nums font-medium text-[#141413]">
                      {formatINR(totalFamilySpend)}
                    </span>{" "}
                    · Viewing in {dashboardLangMeta.nativeName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFeedFilter("all")}
                  className={`h-8 px-2.5 rounded-[7px] text-[12px] font-medium border transition-colors cursor-pointer ${
                    feedFilter === "all"
                      ? "bg-[#141413] text-white border-[#141413]"
                      : "bg-white text-[#56534D] border-[#E6E3DC] hover:border-[#D3CFC5]"
                  }`}
                >
                  All ({familyEntries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFeedFilter("flagged")}
                  className={`h-8 px-2.5 rounded-[7px] text-[12px] font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    feedFilter === "flagged"
                      ? "bg-[#C43B2B] text-white border-[#C43B2B]"
                      : flaggedCount > 0
                        ? "bg-[#FDF2F0] text-[#C43B2B] border-[#F5D0CA]"
                        : "bg-white text-[#56534D] border-[#E6E3DC]"
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span className="font-mono tabular-nums">
                    Prism Alerts ({flaggedCount})
                  </span>
                </button>
              </div>
            </div>

            {logLoading && (
              <div className="editorial-card p-4 flex items-center gap-3">
                <Loader2
                  className="h-4 w-4 text-[#2E3A8C] animate-spin shrink-0"
                  strokeWidth={1.75}
                />
                <span className="text-[13px] text-[#56534D]">
                  Cleaning dictation, translating via Mayura &amp; checking for
                  anomalies with Sarvam Prism...
                </span>
              </div>
            )}

            {visibleEntries.length === 0 ? (
              <div className="editorial-card p-8 text-center text-[13.5px] text-[#8A867D]">
                No entries match this filter yet. Record a voice note or tap a
                family preset on the left.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleEntries.map((entry) => {
                  const spokenMeta = getLangMeta(entry.spokenLanguage);
                  const riskPct = Math.round(entry.prismRiskProb * 100);
                  const primarySummary =
                    entry.translatedSummary || entry.englishSummary;
                  const showEnglishSub =
                    Boolean(entry.translatedSummary) &&
                    entry.translatedSummary?.trim() !==
                      entry.englishSummary.trim();
                  const isNewest = entry.id === lastLoggedId;

                  return (
                    <article
                      key={entry.id}
                      className={`editorial-card p-4 space-y-3 transition-colors ${
                        isNewest ? "border-[#141413]" : ""
                      }`}
                    >
                      {/* Top Row: Member + Language + Amount */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="text-[14px] font-semibold text-[#141413]">
                            {entry.memberName}
                          </span>
                          <span className="px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] border border-[#E6E3DC] text-[11px] font-medium text-[#56534D]">
                            {entry.memberRole}
                          </span>
                          <span className="px-2 py-0.5 rounded-[5px] bg-[#FAF9F6] border border-[#E6E3DC] text-[11px] text-[#56534D]">
                            {spokenMeta.nativeName} · {spokenMeta.shortLabel}
                          </span>
                          <span className="text-[11.5px] font-mono text-[#8A867D]">
                            {formatShortDate(entry.createdAt)}
                          </span>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono tabular-nums text-[17px] font-semibold tracking-[-0.02em] text-[#141413]">
                            {formatINR(entry.amountInr)}
                          </div>
                        </div>
                      </div>

                      {/* Cleaned Dictation Quote */}
                      <div className="rounded-[8px] bg-[#F3F1EC] border border-[#E6E3DC] px-3 py-2.5">
                        <div className="text-[10.5px] uppercase tracking-[0.07em] font-medium text-[#8A867D] mb-1">
                          Cleaned Dictation ({spokenMeta.name})
                        </div>
                        <p className="text-[13.5px] text-[#141413] leading-relaxed">
                          &ldquo;{entry.cleanedDictation}&rdquo;
                        </p>
                      </div>

                      {/* Translated Summary */}
                      <div className="space-y-1">
                        <p className="text-[13.5px] text-[#141413] leading-snug font-medium">
                          {primarySummary}
                        </p>
                        {showEnglishSub && (
                          <p className="text-[12px] text-[#8A867D]">
                            {entry.englishSummary}
                          </p>
                        )}
                      </div>

                      {/* Category + Prism Risk Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6E3DC]">
                        <span className="px-2.5 py-0.5 rounded-[6px] bg-[#FAF9F6] border border-[#E6E3DC] text-[12px] font-medium text-[#56534D]">
                          {entry.category}
                        </span>

                        {entry.flaggedAsLeak ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-[#FDF2F0] border border-[#F5D0CA] text-[#C43B2B] font-mono tabular-nums text-[12px] font-semibold">
                            <ShieldAlert
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                            <span>Prism Risk {riskPct}%</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-[#EEF8F4] border border-[#C4E7DB] text-[#0E7A5F] font-mono tabular-nums text-[12px] font-medium">
                            <ShieldCheck
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                            <span>Clean · Risk {riskPct}%</span>
                          </span>
                        )}
                      </div>

                      {/* Sarvam Prism Risk Alert Callout */}
                      {entry.flaggedAsLeak && entry.leakNote && (
                        <div className="rounded-[8px] bg-[#FDF2F0] border border-[#F5D0CA] px-3 py-2.5 flex items-start gap-2.5">
                          <AlertTriangle
                            className="h-4 w-4 text-[#C43B2B] shrink-0 mt-0.5"
                            strokeWidth={1.75}
                          />
                          <div className="text-[12.5px] text-[#C43B2B] leading-relaxed">
                            <span className="font-semibold">
                              Sarvam Prism Leak Alert:{" "}
                            </span>
                            {entry.leakNote}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
