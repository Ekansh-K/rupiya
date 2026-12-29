"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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

import { History } from "@/components/History";
import { day, ledger, total, weekStart } from "@/lib/ledger";
import { getUiText } from "@/lib/i18n";
import { ExpenseReview, spokenDraft } from "@/components/ExpenseReview";
import { useExpenseRecorder } from "@/components/useExpenseRecorder";

const SPRING_PILL = { type: "spring", stiffness: 460, damping: 34 } as const;
const languageLabelByCode = new Map(
  SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang.nativeName]),
);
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
    profile,
    updateProfile,
    language,
    familyEntries,
    transactions,
    addFamilyEntry,
    voiceDraft,
    setVoiceDraft,
    removeFamilyEntry,
    totalMonthlyLeaksInr,
    totalMoneyRescuedInr,
    openLeaksCount,
    warranties,
  } = useChupkeSe();

  const family =
    profile.familyMode ??
    Boolean(
      profile.familyMembers?.length ||
      familyEntries.some((e) => e.memberName !== "Self"),
    );
  const today = day(),
    monday = weekStart(today),
    previous = weekStart(today, -1);
  const rows = ledger(transactions, familyEntries).filter(
    (t) => family || t.member === "Self",
  );
  const weekly = rows.filter((t) => t.date >= monday && t.date <= today);
  const change =
    total(weekly) -
    total(rows.filter((t) => t.date >= previous && t.date < monday));
  const categories = new Map<string, number>();
  const shares = new Map<string, number>();
  for (const row of weekly) {
    categories.set(
      row.category,
      (categories.get(row.category) ?? 0) + row.amountInr,
    );
    const people = row.splitWith?.length ? row.splitWith : [row.member];
    people.forEach((name, i) =>
      shares.set(
        name,
        (shares.get(name) ?? 0) +
          (Math.floor((row.amountInr * 100) / people.length) +
            (i < Math.round(row.amountInr * 100) % people.length ? 1 : 0)) /
            100,
      ),
    );
  }
  const biggest = [...categories].sort((a, b) => b[1] - a[1])[0];

  const [digestLangOverride, setDigestLangOverride] =
    useState<IndianLanguageCode | null>(null);
  const digestLang = digestLangOverride ?? language;
  const recapKey = JSON.stringify([
    family,
    monday,
    digestLang,
    weekly.map((t) => [t.id, t.amountInr, t.merchant, t.member]),
  ]);
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);
  const [recap, setRecap] = useState<{ key: string; data: DigestResponse }>();
  const digestData = recap?.key === recapKey ? recap.data : null;
  const [showScript, setShowScript] = useState(false);

  const digestAudioRef = useRef<HTMLAudioElement | null>(null);
  const [digestPlaying, setDigestPlaying] = useState(false);
  const [digestCurrent, setDigestCurrent] = useState(0);
  const [digestDuration, setDigestDuration] = useState(0);

  // Add Expense Card state
  const [canPin, setCanPin] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState("self");
  const [newMember, setNewMember] = useState<string | null>(null);
  const members = useMemo(
    () => [
      { id: "self", memberName: "Self", memberRole: "Self" },
      ...(profile.familyMembers ?? []).map((name) => ({
        id: name,
        memberName: name,
        memberRole: "Family",
      })),
    ],
    [profile.familyMembers],
  );
  const [spokenOverride, setSpokenLang] = useState<IndianLanguageCode>();
  const spokenLang = spokenOverride ?? language;
  const [noteText, setNoteText] = useState("");
  const [logLoading, setLogLoading] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const expenseCard = useRef<HTMLElement>(null);
  const [lastAdded, setReceipt] = useState<FamilyEntry | null>(null);
  const receipt = familyEntries.find(
    (e) => e.id === lastAdded?.id && (family || e.memberName === "Self"),
  );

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

  const toggleDigestPlay = () => {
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
  };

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
          recentFamilyEntries: weekly.map((t) => ({
            memberName: t.member,
            memberRole: t.member,
            englishSummary: t.merchant,
            amountInr: t.amountInr,
            createdAt: t.date,
          })),
          upcomingWarranty: warranties.find(
            (w) => w.returnEvidence && w.returnDeadline >= today,
          )?.productName,
        }),
      });

      const data = (await response.json()) as DigestResponse;
      if (!response.ok || data.error) {
        throw new Error(data.error || "Could not generate weekly audio.");
      }

      setDigestPlaying(false);
      setDigestCurrent(0);
      setDigestDuration(0);
      setRecap({ key: recapKey, data });
    } catch (err) {
      setDigestError(
        err instanceof Error ? err.message : "Could not generate weekly audio.",
      );
    } finally {
      setDigestLoading(false);
    }
  };

  const selectedMember =
    members.find((m) => m.id === selectedMemberId) ?? members[0];

  const recorder = useExpenseRecorder(
    spokenLang,
    selectedMember.memberName,
    (entry) => {
      setReceipt(null);
      setLogError(null);
      setVoiceDraft(entry);
      expenseCard.current?.scrollIntoView({ block: "start" });
    },
  );
  const submitTextEntry = useCallback(async () => {
    const textToSend = noteText.trim();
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

    try {
      const response = await fetch("/api/family/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: textToSend,
          memberName: selectedMember.memberName,
          memberRole: selectedMember.memberRole,
          spokenLanguage: spokenLang,
          targetLanguage: language,
        }),
      });

      const data = (await response.json()) as LogApiResponse;
      if (!response.ok || data.error || !data.entry) {
        throw new Error(data.error || "Failed to log entry.");
      }

      if (!(data.entry.amountInr > 0)) {
        setLogError("Check the amount and tap Log expense. Nothing was saved.");
        return;
      }
      addFamilyEntry(data.entry);
      setReceipt(data.entry);

      setNoteText("");
    } catch (err) {
      setLogError(
        err instanceof TypeError
          ? "Couldn’t connect. Your note is here. Try again when online."
          : err instanceof Error
            ? err.message
            : "Could not log entry.",
      );
    } finally {
      setLogLoading(false);
    }
  }, [noteText, selectedMember, spokenLang, language, addFamilyEntry]);

  useEffect(() => {
    function readVoiceDraft() {
      const params = new URLSearchParams(window.location.hash.slice(1));
      if (params.has("entry") || params.has("speak")) {
        const target = expenseCard.current?.querySelector<HTMLElement>(
          params.has("speak") ? "#speak" : "#entry",
        );
        target?.focus();
        target?.scrollIntoView({ block: "center" });
        window.history.replaceState(null, "", location.pathname);
        return;
      }
      if (!params.has("expense")) return;
      window.history.replaceState(
        null,
        "",
        location.pathname + location.search,
      );
      const code = params.get("lang");
      const spoken = SUPPORTED_LANGUAGES.find(
        (lang) => lang.code === (code === "or" ? "od-IN" : code + "-IN"),
      );
      setSelectedMemberId("self");
      if (spoken) setSpokenLang(spoken.code);
      const text = params.get("expense")?.trim() ?? "";
      setNoteText("");
      setReceipt(null);
      setLogError(null);
      expenseCard.current?.scrollIntoView({ block: "center" });
      if (text) setVoiceDraft(spokenDraft(text, spoken?.code ?? "en-IN"));
      else document.getElementById("entry")?.focus();
    }

    const frame = requestAnimationFrame(() => {
      setCanPin(Boolean(window.RupiyaDevice?.pinWidget));
      readVoiceDraft();
    });
    window.addEventListener("hashchange", readVoiceDraft);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", readVoiceDraft);
    };
  }, [setVoiceDraft]);

  const digestProgressPct =
    digestDuration > 0
      ? Math.min(100, Math.round((digestCurrent / digestDuration) * 100))
      : 0;

  const [feedFilter, setFeedFilter] = useState<"all" | "flagged">("all");
  const entries = familyEntries
    .filter((e) => family || e.memberName === "Self")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const flagged = entries.filter((e) => e.flaggedAsLeak);
  const visibleEntries = feedFilter === "flagged" ? flagged : entries;
  const filterTabs = [
    { id: "all", label: "All", count: entries.length },
    { id: "flagged", label: "Flagged", count: flagged.length },
  ] as const;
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
    <AppShell title={getUiText(language, "navFamily")}>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--bg-well)] p-1 mb-4 max-w-md">
        {[false, true].map((mode) => (
          <button
            key={String(mode)}
            aria-pressed={family === mode}
            className={family === mode ? "solid" : ""}
            onClick={() => {
              setSelectedMemberId("self");
              updateProfile({ familyMode: mode });
            }}
          >
            {getUiText(language, mode ? "family" : "personal")}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Add an expense FIRST + This week below */}
        <div className="lg:col-span-5 space-y-5">
          {/* 1. Add an expense Card */}
          {voiceDraft ? (
            <ExpenseReview
              key={voiceDraft.id}
              draft={voiceDraft}
              onCancel={() => setVoiceDraft(null)}
              onConfirm={(entry) => {
                if (entry.memberName !== "Self")
                  updateProfile({ familyMode: true });
                setSelectedMemberId(
                  entry.memberName === "Self" ? "self" : entry.memberName,
                );
                addFamilyEntry(entry);
                setReceipt(entry);
                setVoiceDraft(null);
                setNoteText("");
                setFeedFilter("all");
              }}
            />
          ) : (
            <section
              ref={expenseCard}
              className="editorial-card p-4 sm:p-5 space-y-3.5"
            >
              {receipt && (
                <div
                  role="status"
                  className="flex items-center gap-3 rounded-xl border border-[var(--safe-border)] bg-[var(--safe-bg)] p-3 text-[var(--safe)]"
                >
                  <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1 text-[13px]">
                    <strong className="block text-[15px]">
                      {formatINR(receipt.amountInr)} logged
                    </strong>
                    <p className="break-words">
                      {receipt.englishSummary || receipt.rawTranscript}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="min-h-11 px-1 text-sm font-semibold underline underline-offset-4"
                    onClick={() => {
                      removeFamilyEntry(receipt.id);
                      setNoteText(receipt.rawTranscript);
                      setReceipt(null);
                    }}
                  >
                    Undo
                  </button>
                </div>
              )}
              <div className="text-[11px] uppercase tracking-[0.08em] font-semibold text-[var(--ink-muted)]">
                Add an expense
              </div>

              {/* Member Pills + Spoken Language */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className={family ? "flex flex-wrap gap-1.5" : "hidden"}>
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
                  <button
                    type="button"
                    className="rounded-full border border-[var(--border-hairline)] px-3 text-sm"
                    onClick={() => setNewMember("")}
                  >
                    + Add member
                  </button>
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

              {family && !!profile.familyMembers?.length && (
                <details>
                  <summary>Manage members</summary>
                  {profile.familyMembers.map((m) => (
                    <div className="line" key={m}>
                      {m}
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            confirm(
                              "Remove " +
                                m +
                                " from future expenses? Existing entries will stay.",
                            )
                          ) {
                            setSelectedMemberId("self");
                            updateProfile({
                              familyMembers: profile.familyMembers?.filter(
                                (n) => n !== m,
                              ),
                            });
                          }
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </details>
              )}
              {family && newMember !== null && (
                <form
                  className="flex gap-3 text-sm"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const name = newMember.trim();
                    if (
                      !name ||
                      members.some(
                        (m) =>
                          m.memberName.toLowerCase() === name.toLowerCase(),
                      )
                    )
                      return;
                    updateProfile({
                      familyMembers: [...(profile.familyMembers ?? []), name],
                    });
                    setSelectedMemberId(name);
                    setNewMember(null);
                  }}
                >
                  <input
                    autoFocus
                    aria-label="Member name"
                    placeholder="Member name"
                    maxLength={40}
                    className="min-w-0 flex-1 rounded-lg bg-[var(--bg-well)] p-3"
                    value={newMember}
                    onChange={(event) => setNewMember(event.target.value)}
                  />
                  <button
                    disabled={
                      !newMember.trim() ||
                      members.some(
                        (m) =>
                          m.memberName.toLowerCase() ===
                          newMember.trim().toLowerCase(),
                      )
                    }
                    className="disabled:opacity-40"
                  >
                    Add
                  </button>
                  <button type="button" onClick={() => setNewMember(null)}>
                    Cancel
                  </button>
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
                  id="entry"
                  aria-label="Expense description"
                  disabled={logLoading || recorder.busy || recorder.recording}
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
                    disabled={logLoading || recorder.busy}
                    onClick={recorder.toggle}
                    id="speak"
                    data-recording={recorder.recording}
                    className={`relative h-10 px-3.5 rounded-[10px] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 border cursor-pointer disabled:opacity-50 shrink-0 ${
                      recorder.recording
                        ? "bg-[var(--danger-bg)] border-[var(--danger)] text-[var(--danger)]"
                        : "btn-lift btn-lift-safe bg-[var(--safe-bg)] border-[var(--safe-border)] text-[var(--safe)]"
                    }`}
                  >
                    {recorder.recording ? (
                      <>
                        <Square
                          className="h-3.5 w-3.5 fill-current"
                          strokeWidth={2}
                        />
                        <span className="tabular-nums">
                          {formatSeconds(recorder.seconds)}
                        </span>
                      </>
                    ) : (
                      <LiftText>
                        <Mic className="h-4 w-4" strokeWidth={1.8} />
                        <span>{recorder.busy ? "Processing…" : "Dictate"}</span>
                      </LiftText>
                    )}
                  </motion.button>

                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    disabled={
                      logLoading ||
                      recorder.busy ||
                      recorder.recording ||
                      !noteText.trim()
                    }
                    className="btn-lift btn-lift-primary flex-1 h-10 px-4 rounded-[10px] bg-[var(--btn-primary-bg)] disabled:opacity-50 text-[var(--btn-primary-ink)] text-[13px] font-medium inline-flex items-center justify-center cursor-pointer"
                  >
                    {logLoading ? (
                      <>
                        <Loader2
                          className="mr-2 h-4 w-4 animate-spin"
                          strokeWidth={2}
                        />
                        Saving…
                      </>
                    ) : (
                      <LiftText>Log expense</LiftText>
                    )}
                  </motion.button>
                </div>
              </form>

              {(recorder.error || logError) && (
                <div className="rounded-[9px] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3 py-2 text-[12.5px] text-[var(--danger)] flex items-center gap-2">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.7}
                  />
                  <span>{recorder.error || logError}</span>
                </div>
              )}
            </section>
          )}

          {canPin && (
            <button
              type="button"
              className="soft w-full"
              onClick={() => window.RupiyaDevice?.pinWidget()}
            >
              Add home screen widget
            </button>
          )}
          {/* 2. This week (Dark Card with Banknote ₹ Engraving) */}
          <section className="forest-dark-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <Headphones
                className="h-4 w-4 text-[var(--hero-muted)] shrink-0"
                strokeWidth={1.8}
              />
              <span className="text-[15px] font-semibold text-[var(--hero-ink)]">
                {getUiText(language, "week")}
              </span>
            </div>

            <div className="font-display text-3xl">
              {formatINR(total(weekly))}
            </div>
            <p>
              {change === 0
                ? "Same as last week"
                : formatINR(Math.abs(change)) +
                  (change > 0 ? " more" : " less") +
                  " than last week"}
              {biggest && " · Top category: " + biggest[0]}
            </p>
            {family &&
              [...shares].map(([name, value]) => (
                <div className="line" key={name}>
                  <span>{name}</span>
                  <strong>{formatINR(value)}</strong>
                </div>
              ))}
            <h3 className="font-semibold text-sm">Weekly audio recap</h3>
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

        <div className="lg:col-span-7 space-y-5">
          {/* Right Column: Activity feed with Expandable Regional Transcripts */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[13px] uppercase tracking-[0.08em] font-semibold text-[var(--ink-muted)]">
                Activity feed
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
                  ? "No flagged expenses."
                  : "No expenses logged yet."}
              </div>
            ) : (
              <ul className="editorial-card divide-y divide-[var(--border-hairline)] overflow-hidden">
                <AnimatePresence initial={false}>
                  {visibleEntries.map((entry) => {
                    const summary =
                      entry.translatedSummary || entry.englishSummary;
                    const spokenLabel =
                      languageLabelByCode.get(entry.spokenLanguage) ??
                      entry.spokenLanguage;
                    const originalTranscript =
                      entry.rawTranscript?.trim() ||
                      entry.cleanedDictation?.trim() ||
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
          <details>
            <summary className="py-3 font-semibold">
              Edit or search expenses
            </summary>
            <History personal={!family} full />
          </details>
        </div>
      </div>
    </AppShell>
  );
}
