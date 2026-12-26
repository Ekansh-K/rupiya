"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Scale,
  Volume2,
  X,
} from "lucide-react";
import { useChupkeSe } from "@/lib/store";
import { formatINR } from "@/lib/finance";
import {
  SUPPORTED_LANGUAGES,
  type IndianLanguageCode,
  type MoneyLeak,
  type RecoveryKit,
} from "@/types/chupkese";

type DrawerTab = "email" | "revoke" | "script";

function extractEmailAddress(recipientHint: string): string {
  const match = recipientHint.match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/
  );
  return match ? match[0] : "";
}

export function RecoveryDrawer() {
  const {
    activeRecoveryLeak,
    closeRecoveryDrawer,
    language,
    updateLeakStatus,
  } = useChupkeSe();

  const [kitCache, setKitCache] = useState<Record<string, RecoveryKit>>({});
  const [audioCache, setAudioCache] = useState<Record<string, string>>({});

  const handleCacheKit = useCallback((key: string, kit: RecoveryKit) => {
    setKitCache((prev) => ({ ...prev, [key]: kit }));
  }, []);

  const handleCacheAudio = useCallback((key: string, audioUrl: string) => {
    setAudioCache((prev) => ({ ...prev, [key]: audioUrl }));
  }, []);

  if (!activeRecoveryLeak) return null;

  const cacheKey = `${activeRecoveryLeak.id}::${language}`;

  return (
    <RecoveryDrawerPanel
      key={activeRecoveryLeak.id}
      leak={activeRecoveryLeak}
      language={language}
      cacheKey={cacheKey}
      kit={kitCache[cacheKey] ?? null}
      cachedAudioUrl={audioCache[cacheKey] ?? null}
      onCacheKit={handleCacheKit}
      onCacheAudio={handleCacheAudio}
      onClose={closeRecoveryDrawer}
      onMarkDisputed={() => {
        updateLeakStatus(activeRecoveryLeak.id, "disputed");
        closeRecoveryDrawer();
      }}
      onMarkRecovered={(amount) => {
        updateLeakStatus(activeRecoveryLeak.id, "recovered", amount);
        closeRecoveryDrawer();
      }}
    />
  );
}

interface RecoveryDrawerPanelProps {
  leak: MoneyLeak;
  language: IndianLanguageCode;
  cacheKey: string;
  kit: RecoveryKit | null;
  cachedAudioUrl: string | null;
  onCacheKit: (key: string, kit: RecoveryKit) => void;
  onCacheAudio: (key: string, url: string) => void;
  onClose: () => void;
  onMarkDisputed: () => void;
  onMarkRecovered: (amountInr: number) => void;
}

function RecoveryDrawerPanel({
  leak,
  language,
  cacheKey,
  kit,
  cachedAudioUrl,
  onCacheKit,
  onCacheAudio,
  onClose,
  onMarkDisputed,
  onMarkRecovered,
}: RecoveryDrawerPanelProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>("email");
  const [editedEmailByKey, setEditedEmailByKey] = useState<
    Record<string, string>
  >({});
  const [escalationOpen, setEscalationOpen] = useState(false);
  const [fetchError, setFetchError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [copiedTarget, setCopiedTarget] = useState<
    "email" | "escalation" | null
  >(null);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const langOption =
    SUPPORTED_LANGUAGES.find((item) => item.code === language) ??
    SUPPORTED_LANGUAGES[0];

  const activeError =
    !kit && fetchError?.key === cacheKey ? fetchError.message : null;
  const isLoadingKit = !kit && !activeError;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (kit) return;

    const controller = new AbortController();
    let cancelled = false;

    const loadKit = async () => {
      try {
        const res = await fetch("/api/recover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ leak, language }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const errPayload = await res.json().catch(() => null);
          throw new Error(
            errPayload?.error || `Recovery kit request failed (${res.status})`
          );
        }

        const data = await res.json();
        const resolvedKit: RecoveryKit =
          data?.kit ?? data?.recoveryKit ?? data;

        if (!cancelled) {
          onCacheKit(cacheKey, resolvedKit);
        }
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setFetchError({
          key: cacheKey,
          message:
            err instanceof Error
              ? err.message
              : "Could not draft recovery kit right now.",
        });
      }
    };

    void loadKit();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [leak, language, cacheKey, kit, onCacheKit, retryToken]);

  const recoveryAmount = leak.isRecurringMonthly
    ? leak.annualizedDrainInr
    : leak.amountInr;

  const emailBody = kit
    ? (editedEmailByKey[cacheKey] ?? kit.disputeEmailBody)
    : "";

  const handleCopy = async (text: string, target: "email" | "escalation") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((curr) => (curr === target ? null : curr));
      }, 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleGenerateRehearsalAudio = async () => {
    if (!kit?.audioScriptForRehearsal || isGeneratingAudio) return;

    if (cachedAudioUrl && audioRef.current) {
      if (isPlayingAudio) {
        audioRef.current.pause();
      } else {
        void audioRef.current.play();
      }
      return;
    }

    setIsGeneratingAudio(true);
    setAudioError(null);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: kit.audioScriptForRehearsal,
          languageCode: language,
          speaker: langOption.defaultSpeaker,
        }),
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => null);
        throw new Error(errPayload?.error || `Audio failed (${res.status})`);
      }

      const data = await res.json();
      const url: string | undefined = data?.audioDataUrl ?? data?.audio;
      if (!url) throw new Error("Empty audio response.");

      onCacheAudio(cacheKey, url);
      window.setTimeout(() => {
        if (audioRef.current) {
          void audioRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err) {
      setAudioError(
        err instanceof Error ? err.message : "Could not synthesize audio."
      );
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const mailtoHref = kit
    ? `mailto:${encodeURIComponent(
        extractEmailAddress(kit.recipientHint)
      )}?subject=${encodeURIComponent(kit.subject)}&body=${encodeURIComponent(
        emailBody
      )}`
    : "#";

  const tabs: { id: DrawerTab; label: string }[] = [
    { id: "email", label: "Email" },
    { id: "revoke", label: "Revoke" },
    { id: "script", label: "Call Script" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-drawer-title"
    >
      <div
        className="fixed inset-0 bg-[#16221B]/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90dvh] sm:max-h-none sm:h-full w-full sm:max-w-lg flex-col rounded-t-2xl sm:rounded-none bg-[#F4F2EC] border-t sm:border-t-0 sm:border-l border-[#D8D5CA] shadow-[0_-12px_36px_rgba(22,34,27,0.22)] sm:shadow-[-12px_0_36px_rgba(22,34,27,0.16)] overflow-hidden">
        {/* Clean Header */}
        <div className="bg-[#FDFCF9] border-b border-[#D8D5CA] px-4 sm:px-5 pt-2.5 sm:pt-4 pb-3.5">
          <div
            className="sm:hidden mx-auto mb-2.5 h-1 w-10 rounded-full bg-[#B8C0A8]"
            aria-hidden="true"
          />

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h2
                id="recovery-drawer-title"
                className="text-[17px] font-semibold tracking-[-0.015em] text-[#16221B] truncate"
              >
                {leak.merchant}
              </h2>
              <span className="tabular-nums text-[15px] font-semibold text-[#B33A2A] shrink-0">
                {formatINR(leak.amountInr)}
                {leak.isRecurringMonthly ? "/mo" : ""}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="h-8 w-8 rounded-[8px] border border-[#D8D5CA] bg-[#FDFCF9] hover:bg-[#E9E6DD] text-[#3F4F45] hover:text-[#16221B] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>

          <div className="mt-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#E9E6DD] border border-[#D8D5CA] px-2.5 py-1 text-[11.5px] font-medium text-[#3F4F45] max-w-full">
              <Scale
                className="h-3 w-3 text-[#68756A] shrink-0"
                strokeWidth={1.6}
              />
              <span className="truncate">
                {kit?.ruleCitation || leak.indianRuleHint}
              </span>
            </span>
          </div>
        </div>

        {/* 3 Crisp Tabs */}
        <div className="bg-[#FDFCF9] border-b border-[#D8D5CA] px-4 sm:px-5 flex items-center gap-6 shrink-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-2.5 text-[13px] whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? "text-[#16221B] font-semibold"
                    : "text-[#68756A] hover:text-[#16221B]"
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#16221B] rounded-t-full" />
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
          {isLoadingKit && (
            <div className="editorial-card p-4 space-y-3">
              <div className="flex items-center gap-2 text-[13px] text-[#3F4F45]">
                <Loader2
                  className="h-4 w-4 animate-spin text-[#284B45]"
                  strokeWidth={1.8}
                />
                <span>Drafting recovery kit…</span>
              </div>
              <div className="space-y-2">
                <div className="h-3.5 w-2/3 rounded bg-[#E9E6DD] animate-pulse" />
                <div className="h-3 w-full rounded bg-[#E9E6DD] animate-pulse" />
                <div className="h-28 w-full rounded-[10px] bg-[#E9E6DD] animate-pulse" />
              </div>
            </div>
          )}

          {activeError && (
            <div className="rounded-[12px] bg-[#FBF0EE] border border-[#EFCBC5] p-4 space-y-3">
              <div className="flex items-start gap-2 text-[#B33A2A] text-[13px]">
                <AlertCircle
                  className="h-4 w-4 mt-0.5 shrink-0"
                  strokeWidth={1.6}
                />
                <span>{activeError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFetchError(null);
                  setRetryToken((t) => t + 1);
                }}
                className="h-8.5 px-3 rounded-[8px] bg-[#FDFCF9] border border-[#EFCBC5] text-[12.5px] font-medium text-[#B33A2A] hover:bg-[#F4F2EC] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Tab 1: Email */}
          {kit && activeTab === "email" && (
            <div className="space-y-3">
              <div className="editorial-card divide-y divide-[#D8D5CA]">
                <div className="px-3.5 py-2 flex items-baseline gap-2.5 text-[12.5px]">
                  <span className="w-12 shrink-0 text-[#68756A]">To</span>
                  <span className="text-[#16221B] truncate">
                    {kit.recipientHint}
                  </span>
                </div>
                <div className="px-3.5 py-2 flex items-baseline gap-2.5 text-[12.5px]">
                  <span className="w-12 shrink-0 text-[#68756A]">Subject</span>
                  <span className="font-medium text-[#16221B] truncate">
                    {kit.subject}
                  </span>
                </div>
              </div>

              <textarea
                aria-label="Dispute email body"
                value={emailBody}
                onChange={(e) =>
                  setEditedEmailByKey((prev) => ({
                    ...prev,
                    [cacheKey]: e.target.value,
                  }))
                }
                rows={11}
                className="w-full editorial-card p-3.5 text-[13px] leading-[1.6] text-[#16221B] focus:outline-none focus:border-[#3A5A40] resize-y"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `Subject: ${kit.subject}\n\n${emailBody}`,
                      "email"
                    )
                  }
                  className="h-9.5 px-4 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedTarget === "email" ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 text-[#A3B18A]"
                        strokeWidth={2}
                      />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <a
                  href={mailtoHref}
                  className="h-9.5 px-4 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] hover:bg-[#E9E6DD] text-[#16221B] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink
                    className="h-3.5 w-3.5 text-[#3F4F45]"
                    strokeWidth={1.6}
                  />
                  <span>Open Mail</span>
                </a>
              </div>
            </div>
          )}

          {/* Tab 2: Revoke */}
          {kit && activeTab === "revoke" && (
            <div className="space-y-3">
              <div className="editorial-card p-4">
                <ol className="space-y-2.5">
                  {kit.upiRevocationSteps.map((step, index) => (
                    <li key={index} className="flex items-start gap-2.5">
                      <span className="mt-0.5 h-5 w-5 shrink-0 rounded-[6px] bg-[#E9E6DD] border border-[#D8D5CA] tabular-nums text-[11px] font-semibold text-[#16221B] inline-flex items-center justify-center">
                        {index + 1}
                      </span>
                      <span className="text-[13px] leading-snug text-[#3F4F45]">
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-[12px] bg-[#FAF3E6] border border-[#EAD4B0] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setEscalationOpen((prev) => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="text-[13px] font-semibold text-[#9E5D14]">
                    RBI / NCH Escalation
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#9E5D14] transition-transform ${
                      escalationOpen ? "rotate-180" : ""
                    }`}
                    strokeWidth={1.7}
                  />
                </button>

                {escalationOpen && (
                  <div className="px-4 pb-4 space-y-2.5">
                    <div className="rounded-[8px] bg-[#FDFCF9] border border-[#EAD4B0] p-3 text-[12.5px] leading-[1.55] text-[#16221B] whitespace-pre-wrap">
                      {kit.rbiOrNchEscalation}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(kit.rbiOrNchEscalation, "escalation")
                      }
                      className="h-8 px-3 rounded-[7px] bg-[#FDFCF9] border border-[#EAD4B0] hover:bg-[#F4F2EC] text-[12px] font-medium text-[#9E5D14] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedTarget === "escalation" ? (
                        <>
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Call Script */}
          {kit && activeTab === "script" && (
            <div className="space-y-3">
              <div className="editorial-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-[#284B45]">
                    Bulbul v4 · {langOption.nativeName}
                  </span>

                  <button
                    type="button"
                    onClick={handleGenerateRehearsalAudio}
                    disabled={isGeneratingAudio}
                    className="h-8.5 px-3 rounded-[8px] bg-[#16221B] hover:bg-[#22352B] disabled:opacity-60 text-[#F4F2EC] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {isGeneratingAudio ? (
                      <>
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          strokeWidth={1.8}
                        />
                        <span>Loading…</span>
                      </>
                    ) : cachedAudioUrl && isPlayingAudio ? (
                      <>
                        <Pause className="h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>Pause</span>
                      </>
                    ) : cachedAudioUrl ? (
                      <>
                        <Play className="h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>Play Audio</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>Play Audio</span>
                      </>
                    )}
                  </button>
                </div>

                {audioError && (
                  <div className="rounded-[8px] bg-[#FBF0EE] border border-[#EFCBC5] px-3 py-1.5 text-[12px] text-[#B33A2A]">
                    {audioError}
                  </div>
                )}

                {cachedAudioUrl && (
                  <audio
                    ref={audioRef}
                    src={cachedAudioUrl}
                    controls
                    onPlay={() => setIsPlayingAudio(true)}
                    onPause={() => setIsPlayingAudio(false)}
                    onEnded={() => setIsPlayingAudio(false)}
                    className="w-full h-9"
                  />
                )}
              </div>

              <div className="editorial-card divide-y divide-[#D8D5CA]">
                {[
                  {
                    label: "Opening",
                    body: kit.negotiationScript.openingLine,
                  },
                  {
                    label: "Pushback",
                    body: kit.negotiationScript.expectedPushback,
                  },
                  {
                    label: "Reply",
                    body: kit.negotiationScript.counterReply,
                  },
                  {
                    label: "Closing",
                    body: kit.negotiationScript.closingLine,
                  },
                ].map((item) => (
                  <div key={item.label} className="px-4 py-3">
                    <div className="text-[11px] font-semibold text-[#68756A]">
                      {item.label}
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#16221B]">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="bg-[#FDFCF9] border-t border-[#D8D5CA] px-4 sm:px-5 py-3 pb-safe flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onMarkDisputed}
            disabled={leak.status === "disputed"}
            className="h-9 px-3.5 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] hover:bg-[#E9E6DD] disabled:opacity-50 text-[#16221B] text-[13px] font-medium transition-colors cursor-pointer"
          >
            Disputed
          </button>

          <button
            type="button"
            onClick={() => onMarkRecovered(recoveryAmount)}
            disabled={leak.status === "recovered"}
            className="h-9 px-3.5 rounded-[9px] bg-[#3A5A40] hover:bg-[#344E41] disabled:opacity-60 text-[#FDFCF9] text-[13px] font-medium tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span>
              {leak.status === "recovered"
                ? "Recovered"
                : `Recovered (+${formatINR(recoveryAmount)})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
