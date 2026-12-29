"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  Landmark,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  RefreshCw,
  Scale,
  Smartphone,
  Volume2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useChupkeSe } from "@/lib/store";
import { LiftText } from "@/components/LiftText";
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

  const cacheKey = activeRecoveryLeak
    ? `${activeRecoveryLeak.id}::${language}`
    : "";

  return (
    <AnimatePresence>
      {activeRecoveryLeak && (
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
            updateLeakStatus(activeRecoveryLeak.id, amount<activeRecoveryLeak.amountInr?"disputed":"recovered", amount);
            closeRecoveryDrawer();
          }}
        />
      )}
    </AnimatePresence>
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
  const [isDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 640 : true
  );
  const [activeTab, setActiveTab] = useState<DrawerTab>(() =>
    leak.category === "upi_autopay_trap" ? "revoke" : "email"
  );
  const [recordingRecovery, setRecordingRecovery] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState<string>(() =>
    String(leak.recoveredAmountInr ?? leak.amountInr)
  );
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

  const parsedRecoveryAmount =
    recoveryInput.trim() === "" ? NaN : Number(recoveryInput);
  const isRecoveryAmountValid =
    Number.isFinite(parsedRecoveryAmount) && parsedRecoveryAmount > 0 && parsedRecoveryAmount <= leak.amountInr;

  const handleSubmitRecovery = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isRecoveryAmountValid) return;
    onMarkRecovered(Math.round(parsedRecoveryAmount));
  };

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
    ? `mailto:${extractEmailAddress(
        kit.recipientHint
      )}?subject=${encodeURIComponent(kit.subject)}&body=${encodeURIComponent(
        emailBody
      )}`
    : "#";

  const whatsappHelplineHref = `https://wa.me/918800001915?text=${encodeURIComponent(
    `Hi National Consumer Helpline (1915), I want to file a billing dispute:\nMerchant: ${leak.merchant}\nAmount: ${formatINR(leak.amountInr)}${leak.isRecurringMonthly ? "/month" : ""}\nDate: ${leak.detectedDate}${leak.transactionRef ? `\nRef: ${leak.transactionRef}` : ""}\nSummary: ${leak.summary}`
  )}`;

  const upiRevokeApps = [
    {
      label: "Google Pay",
      href: "intent://upi/#Intent;scheme=tez;package=com.google.android.apps.nbu.paisa.user;S.browser_fallback_url=https%3A%2F%2Fpay.google.com%2Fabout%2F;end",
    },
    {
      label: "PhonePe",
      href: "intent://#Intent;scheme=phonepe;package=com.phonepe.app;S.browser_fallback_url=https%3A%2F%2Fwww.phonepe.com%2F;end",
    },
    {
      label: "Paytm",
      href: "intent://#Intent;scheme=paytmmp;package=net.one97.paytm;S.browser_fallback_url=https%3A%2F%2Fpaytm.com%2F;end",
    },
    {
      label: "NPCI UPI Help",
      href: "https://www.npci.org.in/what-we-do/upi/dispute-redressal-mechanism",
    },
  ] as const;

  const tabs: { id: DrawerTab; label: string }[] = [
    { id: "email", label: "Email" },
    { id: "revoke", label: "Revoke" },
    { id: "script", label: "Call Script" },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-drawer-title"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <motion.div
        initial={isDesktop ? { x: "100%" } : { y: "100%" }}
        animate={{ x: 0, y: 0 }}
        exit={isDesktop ? { x: "100%" } : { y: "100%" }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
        className="relative z-10 flex max-h-[90dvh] sm:max-h-none sm:h-full w-full sm:max-w-lg flex-col rounded-t-2xl sm:rounded-none bg-[var(--bg-canvas)] border-t sm:border-t-0 sm:border-l border-[var(--border-hairline)] shadow-[0_-12px_36px_rgba(17,26,21,0.28)] sm:shadow-[-12px_0_36px_rgba(17,26,21,0.22)] overflow-hidden"
      >
        {/* Clean Header */}
        <div className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 sm:px-5 pt-2.5 sm:pt-4 pb-3.5">
          <div
            className="sm:hidden mx-auto mb-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)]"
            aria-hidden="true"
          />

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h2
                id="recovery-drawer-title"
                className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)] truncate"
              >
                {leak.merchant}
              </h2>
              <span className="tabular-nums text-[15px] font-semibold text-[var(--danger)] shrink-0">
                {formatINR(leak.amountInr)}
                {leak.isRecurringMonthly ? "/mo" : ""}
              </span>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onClose}
              aria-label="Close"
              className="h-8 w-8 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.6} />
            </motion.button>
          </div>

          <div className="mt-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--bg-well)] border border-[var(--border-hairline)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ink-secondary)] max-w-full">
              <Scale
                className="h-3 w-3 text-[var(--ink-muted)] shrink-0"
                strokeWidth={1.6}
              />
              <span className="truncate">
                {kit?.ruleCitation || leak.indianRuleHint}
              </span>
            </span>
          </div>
        </div>

        {/* 3 Crisp Pill Tabs with Gliding Spring Indicator */}
        <div className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 sm:px-5 py-2.5 shrink-0">
          <div
            role="tablist"
            aria-label="Recovery kit sections"
            className="inline-flex items-center rounded-full bg-[var(--bg-well)] p-1 border border-[var(--border-hairline)] gap-0.5"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3.5 py-1.5 rounded-full text-[12.5px] whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? "text-[var(--ink-primary)] font-semibold"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="recovery-tab-pill"
                      transition={{
                        type: "spring",
                        stiffness: 440,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          data-lenis-prevent
          className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5"
        >
          {/* Expandable Evidence & Guidance */}
          <details className="editorial-card group overflow-hidden">
            <summary className="list-none [&::-webkit-details-marker]:hidden px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none">
              <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[var(--ink-primary)]">
                <FileText
                  className="h-3.5 w-3.5 text-[var(--ink-secondary)] shrink-0"
                  strokeWidth={1.7}
                />
                <span>Evidence &amp; guidance</span>
              </span>
              <ChevronDown
                className="h-4 w-4 text-[var(--ink-muted)] transition-transform duration-200 group-open:rotate-180 shrink-0"
                strokeWidth={1.7}
              />
            </summary>

            <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[var(--border-hairline)] space-y-2.5 text-[12.5px]">
              <p className="text-[var(--ink-secondary)] leading-relaxed">
                {leak.summary}
              </p>

              {leak.evidenceSnippet && (
                <blockquote className="rounded-r-[8px] border-l-2 border-[var(--border-strong)] bg-[var(--bg-well)]/75 px-3 py-2 text-[12px] text-[var(--ink-primary)] leading-snug">
                  &ldquo;{leak.evidenceSnippet}&rdquo;
                </blockquote>
              )}

              {leak.indianRuleHint && (
                <div className="rounded-[8px] bg-[var(--prism-bg)] border border-[var(--prism-border)] px-3 py-2 text-[12px] text-[var(--prism)] leading-snug">
                  {leak.indianRuleHint}
                </div>
              )}
            </div>
          </details>

          {isLoadingKit && (
            <div className="editorial-card p-4 space-y-3">
              <div className="flex items-center gap-2 text-[13px] text-[var(--ink-secondary)]">
                <Loader2
                  className="h-4 w-4 animate-spin text-[var(--prism)]"
                  strokeWidth={1.8}
                />
                <span>Drafting recovery kit…</span>
              </div>
              <div className="space-y-2">
                <div className="h-3.5 w-2/3 rounded bg-[var(--bg-well)] animate-pulse" />
                <div className="h-3 w-full rounded bg-[var(--bg-well)] animate-pulse" />
                <div className="h-28 w-full rounded-[10px] bg-[var(--bg-well)] animate-pulse" />
              </div>
            </div>
          )}

          {activeError && (
            <div className="rounded-[12px] bg-[var(--danger-bg)] border border-[var(--danger-border)] p-4 space-y-3">
              <div className="flex items-start gap-2 text-[var(--danger)] text-[13px]">
                <AlertCircle
                  className="h-4 w-4 mt-0.5 shrink-0"
                  strokeWidth={1.6}
                />
                <span>{activeError}</span>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setFetchError(null);
                  setRetryToken((t) => t + 1);
                }}
                className="h-8.5 px-3 rounded-[8px] bg-[var(--bg-surface-elevated)] border border-[var(--danger-border)] text-[12.5px] font-medium text-[var(--danger)] hover:bg-[var(--bg-well)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>Retry</span>
              </motion.button>
            </div>
          )}

          {/* Tab 1: Email */}
          {kit && activeTab === "email" && (
            <div className="space-y-3">
              <div className="editorial-card divide-y divide-[var(--border-hairline)]">
                <div className="px-3.5 py-2 flex items-baseline gap-2.5 text-[12.5px]">
                  <span className="w-12 shrink-0 text-[var(--ink-muted)]">
                    To
                  </span>
                  <span className="text-[var(--ink-primary)] truncate">
                    {kit.recipientHint}
                  </span>
                </div>
                <div className="px-3.5 py-2 flex items-baseline gap-2.5 text-[12.5px]">
                  <span className="w-12 shrink-0 text-[var(--ink-muted)]">
                    Subject
                  </span>
                  <span className="font-medium text-[var(--ink-primary)] truncate">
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
                className="w-full editorial-card p-3.5 text-[13px] leading-[1.6] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--border-strong)] resize-y"
              />

              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() =>
                    handleCopy(
                      `Subject: ${kit.subject}\n\n${emailBody}`,
                      "email"
                    )
                  }
                  className="btn-lift btn-lift-primary h-9.5 px-4 rounded-[9px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[13px] font-medium inline-flex items-center cursor-pointer"
                >
                  <LiftText>
                    {copiedTarget === "email" ? (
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
                  </LiftText>
                </motion.button>

                <a
                  href={mailtoHref}
                  className="btn-lift btn-lift-surface h-9.5 px-4 rounded-[9px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[var(--ink-primary)] text-[13px] font-medium inline-flex items-center"
                >
                  <LiftText>
                    <ExternalLink
                      className="btn-lift-sub h-3.5 w-3.5 text-[var(--ink-secondary)]"
                      strokeWidth={1.6}
                    />
                    <span>Open Mail</span>
                  </LiftText>
                </a>
              </div>
            </div>
          )}

          {/* Tab 2: Revoke */}
          {kit && activeTab === "revoke" && (
            <div className="space-y-3">
              {/* 1-Tap UPI App Deep Links */}
              <div className="editorial-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-[var(--ink-primary)]">
                    Open UPI App to Cancel AutoPay
                  </span>
                  <Smartphone
                    className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0"
                    strokeWidth={1.7}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {upiRevokeApps.map((app) => (
                    <a
                      key={app.label}
                      href={app.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-lift btn-lift-surface h-10 px-3 rounded-[10px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] flex items-center justify-between gap-1.5 text-[12.5px] font-medium text-[var(--ink-primary)]"
                    >
                      <span className="truncate">{app.label}</span>
                      <ArrowUpRight
                        className="btn-lift-sub h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0"
                        strokeWidth={1.8}
                      />
                    </a>
                  ))}
                </div>

                <p className="text-[11px] text-[var(--ink-muted)]">
                  App links open on mobile; use NPCI UPI Help on desktop.
                </p>
              </div>

              {/* 1-Tap Official Escalation Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={whatsappHelplineHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-[12px] bg-[var(--safe-bg)] hover:opacity-90 border border-[var(--safe-border)] p-3 flex flex-col justify-between gap-1.5 transition-opacity"
                >
                  <div className="flex items-center justify-between gap-1.5 text-[var(--safe)]">
                    <MessageCircle className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" strokeWidth={1.7} />
                  </div>
                  <div className="text-[12px] font-semibold leading-snug text-[var(--ink-primary)]">
                    WhatsApp Consumer Helpline (1915)
                  </div>
                </a>

                <a
                  href="https://cms.rbi.org.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-[12px] bg-[var(--warn-bg)] hover:opacity-90 border border-[var(--warn-border)] p-3 flex flex-col justify-between gap-1.5 transition-opacity"
                >
                  <div className="flex items-center justify-between gap-1.5 text-[var(--warn)]">
                    <Landmark className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" strokeWidth={1.7} />
                  </div>
                  <div className="text-[12px] font-semibold leading-snug text-[var(--ink-primary)]">
                    RBI Ombudsman Portal
                  </div>
                </a>
              </div>

              {/* Numbered Revocation Steps */}
              <div className="editorial-card p-4">
                <ol className="space-y-2.5">
                  {kit.upiRevocationSteps.map((step, index) => (
                    <li key={index} className="flex items-start gap-2.5">
                      <span className="mt-0.5 h-5 w-5 shrink-0 rounded-[6px] bg-[var(--bg-well)] border border-[var(--border-hairline)] tabular-nums text-[11px] font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center">
                        {index + 1}
                      </span>
                      <span className="text-[13px] leading-snug text-[var(--ink-secondary)]">
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-[12px] bg-[var(--warn-bg)] border border-[var(--warn-border)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setEscalationOpen((prev) => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="text-[13px] font-semibold text-[var(--warn)]">
                    RBI / NCH Escalation
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[var(--warn)] transition-transform ${
                      escalationOpen ? "rotate-180" : ""
                    }`}
                    strokeWidth={1.7}
                  />
                </button>

                {escalationOpen && (
                  <div className="px-4 pb-4 space-y-2.5">
                    <div className="rounded-[8px] bg-[var(--bg-surface-elevated)] border border-[var(--warn-border)] p-3 text-[12.5px] leading-[1.55] text-[var(--ink-primary)] whitespace-pre-wrap">
                      {kit.rbiOrNchEscalation}
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() =>
                        handleCopy(kit.rbiOrNchEscalation, "escalation")
                      }
                      className="btn-lift btn-lift-warn h-8 px-3 rounded-[7px] bg-[var(--bg-surface-elevated)] border border-[var(--warn-border)] text-[12px] font-medium text-[var(--warn)] inline-flex items-center gap-1.5 cursor-pointer"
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
                    </motion.button>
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
                  <span className="text-[12px] font-medium text-[var(--prism)]">
                    Bulbul v4 · {langOption.nativeName}
                  </span>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={handleGenerateRehearsalAudio}
                    disabled={isGeneratingAudio}
                    className="btn-lift btn-lift-primary h-8.5 px-3 rounded-[8px] bg-[var(--btn-primary-bg)] disabled:opacity-60 text-[var(--btn-primary-ink)] text-[12.5px] font-medium inline-flex items-center cursor-pointer"
                  >
                    {isGeneratingAudio ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          strokeWidth={1.8}
                        />
                        <span>Loading…</span>
                      </span>
                    ) : (
                      <LiftText>
                        {cachedAudioUrl && isPlayingAudio ? (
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
                      </LiftText>
                    )}
                  </motion.button>
                </div>

                {audioError && (
                  <div className="rounded-[8px] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3 py-1.5 text-[12px] text-[var(--danger)]">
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

              <div className="editorial-card divide-y divide-[var(--border-hairline)]">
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
                    <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                      {item.label}
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-primary)]">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="bg-[var(--bg-surface)] border-t border-[var(--border-hairline)] px-4 sm:px-5 py-3 pb-safe shrink-0">
          <p className="mb-2 text-sm">Rupiya prepares a draft. You submit it to the merchant.</p>
          {recordingRecovery ? (
            <form
              onSubmit={handleSubmitRecovery}
              className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <label
                  htmlFor="recovery-amount-input"
                  className="text-[12px] font-medium text-[var(--ink-secondary)] whitespace-nowrap"
                >
                  Total refunded (₹)
                </label>
                <input
                  id="recovery-amount-input"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  autoFocus
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  className="h-9 w-28 rounded-[9px] bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] px-2.5 text-[13px] font-semibold tabular-nums text-[var(--ink-primary)] focus:outline-none focus:border-[var(--safe)]"
                />
              </div>

              <div className="flex items-center gap-2 ml-auto shrink-0">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setRecoveryInput(
                      String(leak.recoveredAmountInr ?? leak.amountInr)
                    );
                    setRecordingRecovery(false);
                  }}
                  className="btn-lift btn-lift-surface h-9 px-3 rounded-[9px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] text-[13px] font-medium inline-flex items-center cursor-pointer"
                >
                  <LiftText>Cancel</LiftText>
                </motion.button>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.98 }}
                  disabled={!isRecoveryAmountValid}
                  className="btn-lift btn-lift-safe-solid h-9 px-3.5 rounded-[9px] bg-[var(--safe)] disabled:opacity-50 text-[var(--btn-primary-ink)] text-[13px] font-semibold inline-flex items-center cursor-pointer"
                >
                  <LiftText>
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Save</span>
                  </LiftText>
                </motion.button>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-end gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={onMarkDisputed}
                disabled={leak.status === "disputed"}
                className="btn-lift btn-lift-surface h-9 px-3.5 rounded-[9px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] disabled:opacity-50 text-[var(--ink-primary)] text-[13px] font-medium inline-flex items-center cursor-pointer"
              >
                <LiftText>I submitted the dispute</LiftText>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setRecoveryInput(
                    String(leak.recoveredAmountInr ?? leak.amountInr)
                  );
                  setRecordingRecovery(true);
                }}
                className="btn-lift btn-lift-safe-solid h-9 px-3.5 rounded-[9px] bg-[var(--safe)] text-[var(--btn-primary-ink)] text-[13px] font-medium inline-flex items-center cursor-pointer"
              >
                <LiftText>
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                  <span>
                    {leak.status === "recovered"
                      ? "Update recovery"
                      : "Record recovery"}
                  </span>
                </LiftText>
              </motion.button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
