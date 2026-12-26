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
        {/* 1. Flagship Forest-Dark Card: Sunday 45-Second Family Audio Briefing */}
        <section
          aria-label="Sunday 45-Second Family Audio Briefing"
          className="forest-dark-card overflow-hidden shadow-[0_8px_24px_rgba(22,34,27,0.16)]"
        >
          <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#344E41]">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-[#344E41]/85 border border-[#588157]/55 text-[#A3B18A] text-[11px] font-semibold">
                  <Headphones className="h-3 w-3" strokeWidth={1.75} />
                  <span>Bulbul v4 Flash + Mayura</span>
                </span>
                <span className="text-[10.5px] uppercase tracking-[0.09em] font-semibold text-[#A3B18A]">
                  45-Second Mother-Tongue Briefing
                </span>
              </div>
              <h2 className="font-display text-[21px] sm:text-[23px] font-semibold tracking-[-0.02em] text-[#F4F2EC] leading-snug">
                Sunday Family Audio Briefing
              </h2>
              <p className="text-[12.5px] text-[#DAD7CD] leading-relaxed max-w-2xl">
                Generate a warm weekly Rupiya (रुपया) money briefing for Mom or
                Dad in their preferred language — covering rescued cash, open
                leaks, and warranty deadlines.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <Languages
                  className="h-4 w-4 text-[#A3B18A] shrink-0"
                  strokeWidth={1.6}
                />
                <select
                  aria-label="Select Sunday digest language"
                  value={digestLang}
                  onChange={(e) =>
                    setDigestLangOverride(e.target.value as IndianLanguageCode)
                  }
                  className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] px-3 rounded-[9px] bg-[#16221B]/85 border border-[#344E41] hover:border-[#588157] text-[13px] font-medium text-[#F4F2EC] focus:outline-none focus:border-[#A3B18A]"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option
                      key={lang.code}
                      value={lang.code}
                      className="bg-[#16221B] text-[#F4F2EC]"
                    >
                      {lang.nativeName} · {lang.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={digestLoading}
                onClick={() => void handleGenerateDigest()}
                className="min-h-[44px] sm:min-h-[40px] px-4 rounded-[9px] bg-[#A3B18A] hover:bg-[#B8C5A2] disabled:opacity-60 text-[#16221B] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {digestLoading ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      strokeWidth={2}
                    />
                    <span>Generating Briefing...</span>
                  </>
                ) : (
                  <>
                    <FileAudio className="h-4 w-4" strokeWidth={1.8} />
                    <span>Generate Weekly Digest</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Live Digest Context Strip on Deep Pine */}
          <div className="px-4 sm:px-5 py-3 bg-[#16221B]/55 border-b border-[#344E41]/80 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-[#DAD7CD]">
            <span>
              Rescued:{" "}
              <strong className="font-mono tabular-nums text-[#A3B18A] font-semibold">
                {formatINR(totalMoneyRescuedInr)}
              </strong>
            </span>
            <span>
              Monthly Leaks:{" "}
              <strong className="font-mono tabular-nums text-[#F4A69A] font-semibold">
                {formatINR(totalMonthlyLeaksInr)}/mo
              </strong>{" "}
              <span className="font-mono tabular-nums text-[#DAD7CD]/75">
                ({openLeaksCount} open)
              </span>
            </span>
            <span>
              Household Notes:{" "}
              <strong className="font-mono tabular-nums text-[#F4F2EC]">
                {familyEntries.length}
              </strong>
            </span>
            {warranties[0] && (
              <span className="truncate">
                Return Alert:{" "}
                <strong className="font-medium text-[#F4F2EC]">
                  {warranties[0].productName}
                </strong>
              </span>
            )}
          </div>

          {digestError && (
            <div className="m-4 rounded-[10px] bg-[#B33A2A]/25 border border-[#EFCBC5]/40 px-3.5 py-2.5 text-[12.5px] text-[#FBF0EE] flex items-start gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5 text-[#F4A69A]"
                strokeWidth={1.6}
              />
              <span>{digestError}</span>
            </div>
          )}

          {/* Generated Audio Digest Output — Native Script in Parchment + Sage Play Orb */}
          {digestData && (
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-[0.09em] font-semibold text-[#A3B18A]">
                  Weekly Digest in {getLangMeta(digestLang).nativeName} (
                  {getLangMeta(digestLang).name})
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {digestData.productsUsed.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-[5px] bg-[#16221B]/75 text-[#DAD7CD] border border-[#344E41] font-mono text-[11px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-[15.5px] sm:text-[16px] leading-[1.7] text-[#DAD7CD] font-medium">
                  {digestData.scriptNative}
                </p>
                {digestData.scriptEnglish &&
                  digestData.scriptEnglish.trim() !==
                    digestData.scriptNative.trim() && (
                    <p className="text-[12.5px] leading-relaxed text-[#A3B18A]/90 pt-2.5 border-t border-[#344E41]">
                      {digestData.scriptEnglish}
                    </p>
                  )}
              </div>

              {/* Flagship Dark Pine Audio Player Bar with #A3B18A Play Button */}
              <div className="rounded-[12px] bg-[#16221B]/80 border border-[#344E41] px-3.5 py-3">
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
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={toggleDigestPlay}
                      aria-label={
                        digestPlaying
                          ? "Pause weekly digest"
                          : "Play weekly digest"
                      }
                      className="h-11 w-11 rounded-full bg-[#A3B18A] hover:bg-[#B8C5A2] text-[#16221B] flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-sm"
                    >
                      {digestPlaying ? (
                        <Pause className="h-4.5 w-4.5" strokeWidth={2} />
                      ) : (
                        <Play
                          className="h-4.5 w-4.5 translate-x-[1px]"
                          strokeWidth={2}
                        />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-medium text-[#F4F2EC] truncate">
                          {digestPlaying
                            ? "Playing Sunday Briefing via Bulbul v4 Flash..."
                            : digestAutoplayBlocked
                              ? "Tap Play to listen to your weekly audio briefing"
                              : "Ready to play Sunday Family Audio Briefing"}
                        </span>
                        <span className="font-mono tabular-nums text-[#A3B18A] shrink-0">
                          {formatSeconds(digestCurrent)} /{" "}
                          {digestDuration > 0
                            ? formatSeconds(digestDuration)
                            : "--:--"}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#344E41] overflow-hidden">
                        <div
                          className="h-full bg-[#A3B18A] rounded-full transition-all"
                          style={{ width: `${digestProgressPct}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={replayDigest}
                      aria-label="Replay weekly digest"
                      className="h-10 w-10 rounded-[9px] bg-[#22352B] border border-[#344E41] hover:border-[#A3B18A] text-[#DAD7CD] hover:text-[#F4F2EC] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" strokeWidth={1.6} />
                    </button>
                  </div>
                ) : (
                  <p className="text-[12px] text-[#A3B18A]">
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
                <h2 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#16221B]">
                  Zero-Effort Voice Logger
                </h2>
                <span className="px-2 py-0.5 rounded-[6px] bg-[#E7F0EE] text-[#284B45] border border-[#BFD7D2] font-mono text-[11px] font-medium shrink-0">
                  Sarvam Dictate
                </span>
              </div>
              <p className="text-[12.5px] text-[#3F4F45] leading-relaxed">
                Family members speak naturally; Dictate cleans Indian filler
                words, Prism flags overcharges, and Mayura translates to your
                dashboard language.
              </p>
            </div>

            {/* Member Pills — Generous Mobile Tap Targets */}
            <div className="space-y-1.5">
              <div className="text-[11px] uppercase tracking-[0.09em] font-semibold text-[#68756A]">
                Who is speaking?
              </div>
              <div className="flex flex-wrap gap-2">
                {MEMBER_PILLS.map((member) => {
                  const active = selectedMemberId === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedMemberId(member.id)}
                      className={`min-h-[40px] sm:min-h-[34px] px-3.5 rounded-[8px] text-[12.5px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#16221B] text-[#F4F2EC] border-[#16221B]"
                          : "bg-[#FDFCF9] text-[#3F4F45] border-[#D8D5CA] hover:border-[#B8C0A8] hover:text-[#16221B]"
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
                className="block text-[11px] uppercase tracking-[0.09em] font-semibold text-[#68756A]"
              >
                Spoken Language
              </label>
              <select
                id="family-spoken-lang"
                value={spokenLang}
                onChange={(e) =>
                  setSpokenLang(e.target.value as IndianLanguageCode)
                }
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 rounded-[9px] bg-[#F4F2EC] border border-[#D8D5CA] hover:border-[#B8C0A8] text-[13px] font-medium text-[#16221B] focus:outline-none focus:border-[#344E41]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeName} · {lang.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Generous Thumb-Friendly Sarvam Dictate Voice Button */}
            <button
              type="button"
              disabled={logLoading}
              onClick={isRecording ? stopRecording : () => void startRecording()}
              className={`w-full min-h-[84px] rounded-[13px] border px-4 py-4 flex items-center gap-4 transition-all cursor-pointer disabled:opacity-60 text-left ${
                isRecording
                  ? "bg-[#FBF0EE] border-[#B33A2A] text-[#B33A2A] ring-2 ring-[#B33A2A]/20"
                  : "bg-[#EBF2EA]/75 border-[#B8C0A8] hover:border-[#344E41] hover:bg-[#EBF2EA] text-[#16221B]"
              }`}
            >
              <span
                className={`h-[52px] w-[52px] rounded-full flex items-center justify-center shrink-0 transition-all shadow-sm ${
                  isRecording
                    ? "bg-[#B33A2A] text-[#F4F2EC] ring-4 ring-[#B33A2A]/25 animate-pulse"
                    : "bg-gradient-to-br from-[#588157] to-[#3A5A40] text-[#F4F2EC] ring-4 ring-[#A3B18A]/35"
                }`}
              >
                {isRecording ? (
                  <Square className="h-5 w-5 fill-current" strokeWidth={1.75} />
                ) : (
                  <Mic className="h-6 w-6" strokeWidth={1.75} />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {isRecording && (
                    <span className="h-2.5 w-2.5 rounded-full bg-[#B33A2A] animate-pulse shrink-0" />
                  )}
                  <span className="text-[14.5px] font-semibold leading-tight">
                    {isRecording
                      ? "Tap to Stop & Audit Note"
                      : "Tap to Dictate (Sarvam Dictate)"}
                  </span>
                </div>
                <p className="text-[12.5px] text-[#3F4F45] mt-1">
                  {isRecording ? (
                    <span className="font-mono tabular-nums font-semibold text-[#B33A2A]">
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
              className="rounded-[12px] bg-[#F4F2EC] border border-[#D8D5CA] focus-within:border-[#344E41] focus-within:bg-[#FDFCF9] transition-colors p-3.5 space-y-2.5"
            >
              <textarea
                rows={3}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Or type a household bill / cash spend in any Indian language..."
                className="w-full resize-none bg-transparent text-[13px] text-[#16221B] placeholder:text-[#68756A] focus:outline-none leading-relaxed"
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-[#D8D5CA]">
                <span className="text-[11.5px] text-[#68756A]">
                  Translates to {dashboardLangMeta.nativeName}
                </span>
                <button
                  type="submit"
                  disabled={logLoading || !noteText.trim()}
                  className="w-full sm:w-auto min-h-[42px] sm:min-h-[36px] px-4 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] disabled:opacity-50 text-[#F4F2EC] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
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
                      <Send className="h-3.5 w-3.5 text-[#A3B18A]" strokeWidth={1.6} />
                      <span>Log &amp; Audit Entry</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {micError && (
              <div className="rounded-[9px] bg-[#FAF3E6] border border-[#EAD4B0] px-3 py-2.5 text-[12px] text-[#9E5D14] flex items-start gap-2">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 mt-0.5"
                  strokeWidth={1.6}
                />
                <span>{micError}</span>
              </div>
            )}

            {logError && (
              <div className="rounded-[9px] bg-[#FBF0EE] border border-[#EFCBC5] px-3 py-2.5 text-[12px] text-[#B33A2A] flex items-start gap-2">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 mt-0.5"
                  strokeWidth={1.6}
                />
                <span>{logError}</span>
              </div>
            )}

            {lastLoggedProducts.length > 0 && !logLoading && (
              <div className="rounded-[9px] bg-[#EBF2EA] border border-[#C5D7C2] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#3A5A40]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Entry logged &amp; audited by Prism</span>
                </span>
                <div className="flex flex-wrap gap-1">
                  {lastLoggedProducts.map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded-[4px] bg-[#FDFCF9] border border-[#C5D7C2] font-mono text-[10.5px] text-[#3A5A40]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 4 One-Click Family Presets */}
            <div className="pt-3 border-t border-[#D8D5CA] space-y-2.5">
              <div className="text-[11px] uppercase tracking-[0.09em] font-semibold text-[#68756A]">
                One-Click Family Voice Presets
              </div>
              <div className="space-y-2">
                {DEMO_FAMILY_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={logLoading}
                    onClick={() => handleFamilyPreset(preset)}
                    className="w-full min-h-[56px] text-left rounded-[10px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#344E41] hover:bg-[#F4F2EC] p-3 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#16221B]">
                        <Sparkles
                          className="h-3.5 w-3.5 text-[#588157] shrink-0"
                          strokeWidth={1.6}
                        />
                        <span>{preset.label}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[12.5px] font-semibold text-[#344E41] shrink-0">
                        {formatINR(preset.estimatedAmountInr)}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#68756A] mt-1 leading-snug">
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
              <div className="flex items-center gap-2.5 min-w-0">
                <Users className="h-4 w-4 text-[#344E41] shrink-0" strokeWidth={1.6} />
                <div className="min-w-0">
                  <h2 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[#16221B] leading-tight">
                    Cross-Language Household Feed
                  </h2>
                  <p className="text-[12px] text-[#68756A] mt-0.5">
                    Logged total:{" "}
                    <span className="font-mono tabular-nums font-semibold text-[#16221B]">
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
                  className={`min-h-[38px] sm:min-h-[32px] px-3 rounded-[8px] text-[12px] font-medium border transition-colors cursor-pointer ${
                    feedFilter === "all"
                      ? "bg-[#16221B] text-[#F4F2EC] border-[#16221B]"
                      : "bg-[#FDFCF9] text-[#3F4F45] border-[#D8D5CA] hover:border-[#B8C0A8]"
                  }`}
                >
                  All ({familyEntries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFeedFilter("flagged")}
                  className={`min-h-[38px] sm:min-h-[32px] px-3 rounded-[8px] text-[12px] font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    feedFilter === "flagged"
                      ? "bg-[#B33A2A] text-[#F4F2EC] border-[#B33A2A]"
                      : flaggedCount > 0
                        ? "bg-[#FBF0EE] text-[#B33A2A] border-[#EFCBC5]"
                        : "bg-[#FDFCF9] text-[#3F4F45] border-[#D8D5CA]"
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.6} />
                  <span className="font-mono tabular-nums">
                    Prism Alerts ({flaggedCount})
                  </span>
                </button>
              </div>
            </div>

            {logLoading && (
              <div className="editorial-card p-4 flex items-center gap-3 border-[#BFD7D2]">
                <Loader2
                  className="h-4 w-4 text-[#284B45] animate-spin shrink-0"
                  strokeWidth={1.75}
                />
                <span className="text-[13px] text-[#3F4F45]">
                  Cleaning dictation, translating via Mayura &amp; checking for
                  anomalies with Sarvam Prism...
                </span>
              </div>
            )}

            {visibleEntries.length === 0 ? (
              <div className="editorial-card p-8 text-center text-[13.5px] text-[#68756A]">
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
                        isNewest ? "border-[#344E41] ring-1 ring-[#344E41]/25" : ""
                      }`}
                    >
                      {/* Top Row: Member + Language + Amount */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-[14.5px] font-semibold text-[#16221B]">
                            {entry.memberName}
                          </span>
                          <span className="px-2 py-0.5 rounded-[5px] bg-[#E9E6DD] border border-[#D8D5CA] text-[11px] font-medium text-[#3F4F45]">
                            {entry.memberRole}
                          </span>
                          <span className="px-2 py-0.5 rounded-[5px] bg-[#F4F2EC] border border-[#D8D5CA] text-[11px] text-[#3F4F45]">
                            {spokenMeta.nativeName} · {spokenMeta.shortLabel}
                          </span>
                          <span className="text-[11.5px] font-mono text-[#68756A]">
                            {formatShortDate(entry.createdAt)}
                          </span>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-display tabular-nums text-[20px] font-semibold tracking-[-0.02em] text-[#16221B] leading-none">
                            {formatINR(entry.amountInr)}
                          </div>
                        </div>
                      </div>

                      {/* Cleaned Dictation Quote */}
                      <div className="rounded-[9px] bg-[#E9E6DD] border border-[#D8D5CA] px-3 py-2.5">
                        <div className="text-[10.5px] uppercase tracking-[0.07em] font-semibold text-[#68756A] mb-1">
                          Cleaned Dictation ({spokenMeta.name})
                        </div>
                        <p className="text-[13.5px] text-[#16221B] leading-relaxed">
                          &ldquo;{entry.cleanedDictation}&rdquo;
                        </p>
                      </div>

                      {/* Translated Summary */}
                      <div className="space-y-1">
                        <p className="text-[13.5px] text-[#16221B] leading-snug font-medium">
                          {primarySummary}
                        </p>
                        {showEnglishSub && (
                          <p className="text-[12px] text-[#68756A]">
                            {entry.englishSummary}
                          </p>
                        )}
                      </div>

                      {/* Category + Prism Risk Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#D8D5CA]">
                        <span className="px-2.5 py-0.5 rounded-[6px] bg-[#F4F2EC] border border-[#D8D5CA] text-[12px] font-medium text-[#3F4F45]">
                          {entry.category}
                        </span>

                        {entry.flaggedAsLeak ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-[#FBF0EE] border border-[#EFCBC5] text-[#B33A2A] font-mono tabular-nums text-[12px] font-semibold">
                            <ShieldAlert
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                            <span>Prism Risk {riskPct}%</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] bg-[#EBF2EA] border border-[#C5D7C2] text-[#3A5A40] font-mono tabular-nums text-[12px] font-medium">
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
                        <div className="rounded-[9px] bg-[#FBF0EE] border border-[#EFCBC5] px-3 py-2.5 flex items-start gap-2.5">
                          <AlertTriangle
                            className="h-4 w-4 text-[#B33A2A] shrink-0 mt-0.5"
                            strokeWidth={1.75}
                          />
                          <div className="text-[12.5px] text-[#B33A2A] leading-relaxed">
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
