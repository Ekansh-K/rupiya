"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Pause,
  PhoneCall,
  Play,
  RefreshCw,
  Scale,
  ShieldCheck,
  Smartphone,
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

type DrawerTab = "email" | "escalation" | "script";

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

  // Close on Escape and lock body scroll while open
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

  // Fetch Vasooli Recovery Kit when not cached for current leak + language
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
              : "Could not draft Vasooli Recovery Kit right now.",
        });
      }
    };

    void loadKit();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [leak, language, cacheKey, kit, onCacheKit, retryToken]);

  const recoverabilityPct = Math.round(
    (leak.prism?.recoverabilityProb ?? 0.78) * 100
  );
  const recoveryAmount = leak.isRecurringMonthly
    ? leak.annualizedDrainInr
    : leak.amountInr;

  const handleCopy = async (text: string, target: "email" | "escalation") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((curr) => (curr === target ? null : curr));
      }, 2000);
    } catch {
      // Clipboard blocked in restricted contexts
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
        throw new Error(
          errPayload?.error || `Bulbul v4 audio failed (${res.status})`
        );
      }

      const data = await res.json();
      const url: string | undefined = data?.audioDataUrl ?? data?.audio;
      if (!url) throw new Error("Empty audio response from Bulbul v4.");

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
        kit.disputeEmailBody
      )}`
    : "#";

  const tabs: { id: DrawerTab; label: string; icon: React.ElementType }[] = [
    { id: "email", label: "Dispute Email", icon: Mail },
    { id: "escalation", label: "AutoPay & Escalation", icon: ShieldCheck },
    { id: "script", label: "Call Script & Audio", icon: PhoneCall },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-drawer-title"
    >
      {/* Obsidian Pine Scrim */}
      <div
        className="fixed inset-0 bg-[#16221B]/50 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Mobile Bottom Sheet / Desktop Slide-Over Panel */}
      <div className="relative z-10 flex max-h-[92dvh] sm:max-h-none sm:h-full w-full sm:max-w-xl flex-col rounded-t-2xl sm:rounded-none bg-[#F4F2EC] border-t sm:border-t-0 sm:border-l border-[#D8D5CA] shadow-[0_-12px_36px_rgba(22,34,27,0.22)] sm:shadow-[-12px_0_36px_rgba(22,34,27,0.16)] overflow-hidden">
        {/* Top Summary Header */}
        <div className="bg-[#FDFCF9] border-b border-[#D8D5CA] px-4 sm:px-5 pt-2.5 sm:pt-4 pb-4">
          {/* Mobile Sheet Grab Handle */}
          <div
            className="sm:hidden mx-auto mb-3 h-1 w-10 rounded-full bg-[#B8C0A8]"
            aria-hidden="true"
          />

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
                <span className="font-display normal-case text-[12px] font-semibold text-[#16221B]">
                  Rupiya
                </span>
                <span className="font-devanagari text-[11px] text-[#588157]">
                  रुपया
                </span>
                <span>·</span>
                <span className="truncate">
                  Vasooli Recovery Kit ({langOption.nativeName})
                </span>
              </div>
              <h2
                id="recovery-drawer-title"
                className="mt-1 font-display text-[18px] sm:text-[20px] font-semibold tracking-[-0.02em] text-[#16221B] leading-snug"
              >
                {leak.merchant} — {leak.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close recovery drawer"
              className="h-8 w-8 rounded-[9px] border border-[#D8D5CA] bg-[#FDFCF9] hover:bg-[#E9E6DD] text-[#3F4F45] hover:text-[#16221B] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>

          {/* Summary Strip: Amount + Prism Recoverability + Indian Rule Citation */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#FBF0EE] border border-[#EFCBC5] px-2.5 py-1 text-[12px] font-mono tabular-nums font-semibold text-[#B33A2A]">
              {formatINR(leak.amountInr)}
              {leak.isRecurringMonthly
                ? `/mo (${formatINR(leak.annualizedDrainInr)}/yr)`
                : " one-time"}
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#E7F0EE] border border-[#BFD7D2] px-2.5 py-1 text-[12px] font-mono tabular-nums font-medium text-[#284B45]">
              Prism: {recoverabilityPct}% recoverable
            </span>

            <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#E9E6DD] border border-[#D8D5CA] px-2.5 py-1 text-[11.5px] font-medium text-[#3F4F45]">
              <Scale className="h-3 w-3 text-[#68756A] shrink-0" strokeWidth={1.6} />
              <span className="truncate max-w-[240px]">
                {kit?.ruleCitation || leak.indianRuleHint}
              </span>
            </span>
          </div>
        </div>

        {/* Clean Tab Bar */}
        <div className="bg-[#FDFCF9] border-b border-[#D8D5CA] px-4 sm:px-5 flex items-center gap-5 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-3 text-[13px] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? "text-[#16221B] font-semibold"
                    : "text-[#68756A] hover:text-[#16221B]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#16221B] rounded-t-full" />
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 sm:py-5 space-y-4">
          {isLoadingKit && (
            <div className="editorial-card p-5 space-y-4">
              <div className="flex items-center gap-2.5 text-[13px] text-[#3F4F45]">
                <Loader2
                  className="h-4 w-4 animate-spin text-[#284B45]"
                  strokeWidth={1.8}
                />
                <span>
                  Drafting RBI / CCPA Vasooli kit in {langOption.nativeName} via
                  Sarvam 105B…
                </span>
              </div>
              <div className="space-y-2.5">
                <div className="h-4 w-3/4 rounded bg-[#E9E6DD] animate-pulse" />
                <div className="h-3 w-full rounded bg-[#E9E6DD] animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-[#E9E6DD] animate-pulse" />
                <div className="h-28 w-full rounded-[10px] bg-[#E9E6DD] animate-pulse" />
              </div>
            </div>
          )}

          {activeError && (
            <div className="rounded-[12px] bg-[#FBF0EE] border border-[#EFCBC5] p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-[#B33A2A]">
                <AlertCircle
                  className="h-4 w-4 mt-0.5 shrink-0"
                  strokeWidth={1.6}
                />
                <div className="text-[13px] leading-relaxed">{activeError}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFetchError(null);
                  setRetryToken((t) => t + 1);
                }}
                className="h-9 px-3.5 rounded-[8px] bg-[#FDFCF9] border border-[#EFCBC5] text-[12.5px] font-medium text-[#B33A2A] hover:bg-[#F4F2EC] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>Retry Generation</span>
              </button>
            </div>
          )}

          {kit && activeTab === "email" && (
            <div className="space-y-3.5">
              {/* Recipient & Subject Meta */}
              <div className="editorial-card divide-y divide-[#D8D5CA]">
                <div className="px-4 py-2.5 flex items-baseline gap-3">
                  <span className="w-16 shrink-0 text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
                    To
                  </span>
                  <span className="text-[13px] text-[#16221B] break-all">
                    {kit.recipientHint}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-baseline gap-3">
                  <span className="w-16 shrink-0 text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
                    Subject
                  </span>
                  <span className="text-[13px] font-medium text-[#16221B]">
                    {kit.subject}
                  </span>
                </div>
              </div>

              {/* Editorial Email Draft Box */}
              <div className="editorial-card p-4">
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#D8D5CA]">
                  <span className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
                    Ready-to-Send Legal Notice / Dispute
                  </span>
                  {leak.transactionRef && (
                    <span className="font-mono tabular-nums text-[11px] text-[#68756A]">
                      Ref: {leak.transactionRef}
                    </span>
                  )}
                </div>
                <pre className="whitespace-pre-wrap font-mono text-[12.5px] leading-[1.65] text-[#16221B]">
                  {kit.disputeEmailBody}
                </pre>
              </div>

              {/* Copy + Mailto Buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `Subject: ${kit.subject}\n\n${kit.disputeEmailBody}`,
                      "email"
                    )
                  }
                  className="h-10 px-4 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedTarget === "email" ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 text-[#A3B18A]"
                        strokeWidth={2}
                      />
                      <span>Copied Email</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                      <span>Copy Email</span>
                    </>
                  )}
                </button>

                <a
                  href={mailtoHref}
                  className="h-10 px-4 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] hover:bg-[#E9E6DD] text-[#16221B] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink
                    className="h-3.5 w-3.5 text-[#3F4F45]"
                    strokeWidth={1.6}
                  />
                  <span>Open in Mail</span>
                </a>
              </div>
            </div>
          )}

          {kit && activeTab === "escalation" && (
            <div className="space-y-4">
              {/* UPI AutoPay Revocation Steps */}
              <div className="editorial-card p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Smartphone
                      className="h-4 w-4 text-[#3A5A40]"
                      strokeWidth={1.6}
                    />
                    <h3 className="text-[14px] font-semibold text-[#16221B]">
                      UPI AutoPay Mandate Revocation
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#68756A]">
                    GPay · PhonePe · Paytm
                  </span>
                </div>
                <ol className="space-y-2.5">
                  {kit.upiRevocationSteps.map((step, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <span className="mt-0.5 h-5 w-5 shrink-0 rounded-[6px] bg-[#E9E6DD] border border-[#D8D5CA] font-mono tabular-nums text-[11px] font-medium text-[#16221B] inline-flex items-center justify-center">
                        {index + 1}
                      </span>
                      <span className="text-[13px] leading-relaxed text-[#3F4F45]">
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* 30-Day RBI Ombudsman / NCH 1915 Escalation */}
              <div className="rounded-[14px] bg-[#FAF3E6] border border-[#EAD4B0] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#9E5D14]">
                      30-Day Statutory Escalation
                    </div>
                    <h3 className="text-[14px] font-semibold text-[#16221B] mt-0.5">
                      RBI Ombudsman (RB-IOS) / NCH 1915
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(kit.rbiOrNchEscalation, "escalation")
                    }
                    className="h-8 px-2.5 rounded-[7px] bg-[#FDFCF9] border border-[#EAD4B0] hover:bg-[#F4F2EC] text-[12px] font-medium text-[#9E5D14] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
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

                <div className="rounded-[9px] bg-[#FDFCF9]/90 border border-[#EAD4B0] p-3 text-[12.5px] leading-[1.6] text-[#16221B] whitespace-pre-wrap">
                  {kit.rbiOrNchEscalation}
                </div>
              </div>
            </div>
          )}

          {kit && activeTab === "script" && (
            <div className="space-y-4">
              {/* Live Bulbul v4 Audio Rehearsal Card */}
              <div className="editorial-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] uppercase tracking-[0.08em] font-medium text-[#284B45]">
                        Bulbul v4 Audio Rehearsal
                      </span>
                      <span className="rounded-[5px] bg-[#E7F0EE] border border-[#BFD7D2] px-1.5 py-0.5 text-[10.5px] font-medium text-[#284B45]">
                        {langOption.nativeName}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#3F4F45] mt-0.5">
                      Hear the exact assertive line to speak on customer care
                      calls.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateRehearsalAudio}
                    disabled={isGeneratingAudio}
                    className="h-9 px-3.5 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] disabled:opacity-60 text-[#F4F2EC] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {isGeneratingAudio ? (
                      <>
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          strokeWidth={1.8}
                        />
                        <span>Synthesizing…</span>
                      </>
                    ) : cachedAudioUrl && isPlayingAudio ? (
                      <>
                        <Pause className="h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>Pause Voice</span>
                      </>
                    ) : cachedAudioUrl ? (
                      <>
                        <Play className="h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>Play Rehearsal</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>Play Bulbul v4 Audio</span>
                      </>
                    )}
                  </button>
                </div>

                {audioError && (
                  <div className="rounded-[8px] bg-[#FBF0EE] border border-[#EFCBC5] px-3 py-2 text-[12px] text-[#B33A2A]">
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

                <div className="rounded-[9px] bg-[#E9E6DD] border border-[#D8D5CA] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#3F4F45]">
                  &ldquo;{kit.audioScriptForRehearsal}&rdquo;
                </div>
              </div>

              {/* 4-Step Negotiation Script */}
              <div className="space-y-2.5">
                {[
                  {
                    step: "01",
                    label: "Opening",
                    body: kit.negotiationScript.openingLine,
                    accent: "border-l-[#16221B]",
                  },
                  {
                    step: "02",
                    label: "Expected Pushback",
                    body: kit.negotiationScript.expectedPushback,
                    accent: "border-l-[#9E5D14]",
                  },
                  {
                    step: "03",
                    label: "Counter Reply",
                    body: kit.negotiationScript.counterReply,
                    accent: "border-l-[#284B45]",
                  },
                  {
                    step: "04",
                    label: "Closing",
                    body: kit.negotiationScript.closingLine,
                    accent: "border-l-[#3A5A40]",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className={`editorial-card p-3.5 border-l-[3px] ${item.accent}`}
                  >
                    <div className="flex items-center gap-2 text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#68756A]">
                      <span className="font-mono tabular-nums">{item.step}</span>
                      <span>·</span>
                      <span>{item.label}</span>
                    </div>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#16221B]">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sarvam Product Provenance */}
          {kit && kit.productsUsed?.length > 0 && (
            <div className="pt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] uppercase tracking-[0.08em] text-[#68756A] mr-1">
                Generated via
              </span>
              {kit.productsUsed.map((tag) => (
                <span
                  key={tag}
                  className="rounded-[6px] bg-[#E9E6DD] border border-[#D8D5CA] px-2 py-0.5 text-[11px] text-[#3F4F45]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Sticky Bottom Footer Actions */}
        <div className="bg-[#FDFCF9] border-t border-[#D8D5CA] px-4 sm:px-5 py-3.5 pb-safe flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="text-[12px] text-[#68756A]">
            Status:{" "}
            <span className="font-medium capitalize text-[#16221B]">
              {leak.status}
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onMarkDisputed}
              disabled={leak.status === "disputed"}
              className="h-9 px-3.5 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] hover:bg-[#E9E6DD] disabled:opacity-50 text-[#16221B] text-[13px] font-medium transition-colors cursor-pointer"
            >
              {leak.status === "disputed" ? "Disputed" : "Mark Disputed"}
            </button>

            <button
              type="button"
              onClick={() => onMarkRecovered(recoveryAmount)}
              disabled={leak.status === "recovered"}
              className="h-9 px-3.5 rounded-[9px] bg-[#3A5A40] hover:bg-[#344E41] disabled:opacity-60 text-[#FDFCF9] text-[13px] font-medium font-mono tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span>
                {leak.status === "recovered"
                  ? "Recovered"
                  : `Mark Recovered (+${formatINR(recoveryAmount)})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
