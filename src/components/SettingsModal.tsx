"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  APPEARANCE_EVENT,
  PALETTE_OPTIONS,
  applyColorScheme,
  applyContentWidth,
  applyPalette,
  readColorScheme,
  readContentWidth,
  readDocumentPalette,
  type ColorSchemeMode,
  type ContentWidthMode,
  type PaletteOption,
  type RupiyaPaletteId,
} from "@/components/ThemeToggle";
import {
  DISCUSSION_STYLE_OPTIONS,
  FIREWALL_PERSONAS,
  getPersonaConfig,
  REBUTTAL_STYLE_OPTIONS,
  resolveFirewallPersonaFromPreferences,
} from "@/lib/finance";
import { useChupkeSe } from "@/lib/store";
import { LiftText } from "@/components/LiftText";
import {
  SUPPORTED_LANGUAGES,
  type FirewallDiscussionStyle,
  type FirewallPersonaId,
  type FirewallRebuttalStyle,
  type IndianLanguageCode,
} from "@/types/chupkese";

type SettingsSectionId = "appearance" | "general";

const MODAL_SPRING = { type: "spring", stiffness: 380, damping: 32 } as const;

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

function SchemeWireframe({
  mode,
  palette,
}: {
  mode: ColorSchemeMode;
  palette: PaletteOption;
}) {
  const renderHalf = (
    tokens: PaletteOption["lightPreview"],
    clip?: "left" | "right"
  ) => (
    <div
      style={{
        backgroundColor: tokens.canvas,
        clipPath:
          clip === "left"
            ? "inset(0 50% 0 0)"
            : clip === "right"
              ? "inset(0 0 0 50%)"
              : undefined,
      }}
      className="absolute inset-0 p-2.5 flex gap-2"
    >
      {/* Mini left floating dock */}
      <div
        style={{ backgroundColor: tokens.dock }}
        className="w-3.5 rounded-full py-1.5 px-0.5 flex flex-col items-center gap-1.5 shrink-0 self-center"
      >
        <span
          style={{ backgroundColor: tokens.accent }}
          className="h-2 w-2 rounded-full"
        />
        <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
        <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
        <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
      </div>

      {/* Mini content area */}
      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <span
            style={{ backgroundColor: tokens.accent }}
            className="h-2 w-9 rounded-full opacity-75"
          />
          <div className="flex items-center gap-1">
            <span
              style={{ backgroundColor: tokens.surface }}
              className="h-2 w-5 rounded-full"
            />
            <span
              style={{ backgroundColor: tokens.accent }}
              className="h-2 w-2 rounded-full"
            />
          </div>
        </div>

        {/* Hero + right card */}
        <div className="flex-1 grid grid-cols-12 gap-1.5">
          <div
            style={{ backgroundColor: tokens.dock }}
            className="col-span-7 rounded-md p-1.5 flex flex-col justify-between"
          >
            <div className="space-y-1">
              <span className="block h-1 w-8 rounded-full bg-white/35" />
              <span className="block h-2 w-12 rounded-full bg-white/85" />
            </div>
            <span
              style={{ backgroundColor: tokens.accent }}
              className="block h-1.5 w-9 rounded-full"
            />
          </div>

          <div
            style={{ backgroundColor: tokens.surface }}
            className="col-span-5 rounded-md p-1.5 flex flex-col justify-center gap-1"
          >
            <span
              style={{ backgroundColor: tokens.accent }}
              className="block h-1 w-full rounded-full opacity-55"
            />
            <span
              style={{ backgroundColor: tokens.accent }}
              className="block h-1 w-3/4 rounded-full opacity-35"
            />
            <span
              style={{ backgroundColor: tokens.accent }}
              className="block h-1 w-4/5 rounded-full opacity-35"
            />
          </div>
        </div>

        {/* Bottom strip */}
        <div
          style={{ backgroundColor: tokens.surface }}
          className="h-3 rounded-md px-1.5 flex items-center justify-between"
        >
          <span
            style={{ backgroundColor: tokens.accent }}
            className="h-1 w-10 rounded-full opacity-45"
          />
          <span
            style={{ backgroundColor: tokens.accent }}
            className="h-1.5 w-1.5 rounded-full"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative h-[86px] w-full rounded-[10px] overflow-hidden border border-[var(--border-hairline)]">
      {mode === "system" ? (
        <>
          {renderHalf(palette.lightPreview, "left")}
          {renderHalf(palette.darkPreview, "right")}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--border-strong)]/70"
          />
        </>
      ) : mode === "light" ? (
        renderHalf(palette.lightPreview)
      ) : (
        renderHalf(palette.darkPreview)
      )}
    </div>
  );
}

function WidthWireframe({ width }: { width: ContentWidthMode }) {
  const contentWidthClass =
    width === "normal" ? "w-[56%]" : width === "wide" ? "w-[78%]" : "w-full";

  return (
    <div className="relative h-[74px] w-full rounded-[10px] overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 flex items-center">
      {/* Left dock indicator */}
      <div className="w-2.5 h-10 rounded-full bg-[var(--dock-solid)] shrink-0 mr-2 flex flex-col items-center justify-center gap-1">
        <span className="h-1 w-1 rounded-full bg-[var(--dock-pill)]" />
        <span className="h-1 w-1 rounded-full bg-white/30" />
        <span className="h-1 w-1 rounded-full bg-white/30" />
      </div>

      {/* Main viewport container */}
      <div className="flex-1 h-full flex items-center justify-center">
        <div
          className={`${contentWidthClass} h-full flex flex-col gap-1.5 transition-all duration-300`}
        >
          <div className="h-2.5 rounded-sm bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)]" />
          <div className="flex-1 grid grid-cols-12 gap-1">
            <div className="col-span-7 rounded-sm bg-[var(--dock-pill)]/35 border border-[var(--dock-pill)]/45" />
            <div className="col-span-5 rounded-sm bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)]" />
          </div>
        </div>
      </div>
    </div>
  );
}

const WIDTH_OPTIONS: readonly {
  id: ContentWidthMode;
  label: string;
  hint: string;
}[] = [
  { id: "normal", label: "Normal", hint: "Focused · 1024px" },
  { id: "wide", label: "Wide", hint: "Spacious · 1344px" },
  { id: "full", label: "Full", hint: "Full viewport width" },
];

const SCHEME_OPTIONS: readonly {
  id: ColorSchemeMode;
  label: string;
}[] = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { language, setLanguage, profile, updateProfile, reopenOnboarding } =
    useChupkeSe();
  const [showVoiceOverride, setShowVoiceOverride] = useState(false);

  const [section, setSection] = useState<SettingsSectionId>("appearance");
  const [scheme, setScheme] = useState<ColorSchemeMode>("light");
  const [paletteId, setPaletteId] = useState<RupiyaPaletteId>("jade");
  const [widthMode, setWidthMode] = useState<ContentWidthMode>("normal");

  const [incomeDraft, setIncomeDraft] = useState(
    String(profile.monthlyIncomeInr)
  );
  const [hoursDraft, setHoursDraft] = useState(
    String(profile.monthlyWorkHours)
  );
  const [goalNameDraft, setGoalNameDraft] = useState(profile.savingsGoalName);
  const [goalTargetDraft, setGoalTargetDraft] = useState(
    String(profile.savingsGoalTargetInr)
  );
  const [savedBaseline, setSavedBaseline] = useState(false);

  useEffect(() => {
    if (!open) return;
    const sync = () => {
      setScheme(readColorScheme());
      setPaletteId(readDocumentPalette());
      setWidthMode(readContentWidth());
    };
    queueMicrotask(() => {
      sync();
      setIncomeDraft(String(profile.monthlyIncomeInr));
      setHoursDraft(String(profile.monthlyWorkHours));
      setGoalNameDraft(profile.savingsGoalName);
      setGoalTargetDraft(String(profile.savingsGoalTargetInr));
      setSavedBaseline(false);
    });

    window.addEventListener(APPEARANCE_EVENT, sync);
    return () => window.removeEventListener(APPEARANCE_EVENT, sync);
  }, [
    open,
    profile.monthlyIncomeInr,
    profile.monthlyWorkHours,
    profile.savingsGoalName,
    profile.savingsGoalTargetInr,
  ]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  const activePalette =
    PALETTE_OPTIONS.find((item) => item.id === paletteId) ?? PALETTE_OPTIONS[0];

  const currentDiscussionStyle: FirewallDiscussionStyle =
    profile.discussionStyle ?? "firm_disapproval";
  const currentRebuttalStyle: FirewallRebuttalStyle =
    profile.rebuttalStyle ?? "challenge_excuses";
  const autoPersona = resolveFirewallPersonaFromPreferences(
    currentDiscussionStyle,
    currentRebuttalStyle
  );
  const effectivePersona: FirewallPersonaId =
    profile.preferredPersona ?? autoPersona;
  const activePersonaConfig = getPersonaConfig(effectivePersona);

  const handleDiscussionChange = (nextStyle: FirewallDiscussionStyle) => {
    const matched = resolveFirewallPersonaFromPreferences(
      nextStyle,
      currentRebuttalStyle
    );
    updateProfile({
      discussionStyle: nextStyle,
      preferredPersona: matched,
      personaManuallyOverridden: false,
    });
  };

  const handleRebuttalChange = (nextRebuttal: FirewallRebuttalStyle) => {
    updateProfile({
      rebuttalStyle: nextRebuttal,
    });
  };

  const handleManualPersonaSelect = (nextPersona: FirewallPersonaId) => {
    updateProfile({
      preferredPersona: nextPersona,
      personaManuallyOverridden: nextPersona !== autoPersona,
    });
  };

  const handleReopenSetup = () => {
    reopenOnboarding();
    onClose();
    router.push("/");
  };

  const handleSaveBaseline = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedIncome = Number(incomeDraft.replace(/[^0-9]/g, ""));
    const parsedHours = Number(hoursDraft.replace(/[^0-9]/g, ""));
    const parsedTarget = Number(goalTargetDraft.replace(/[^0-9]/g, ""));

    updateProfile({
      monthlyIncomeInr:
        Number.isFinite(parsedIncome) && parsedIncome >= 5000
          ? parsedIncome
          : profile.monthlyIncomeInr,
      monthlyWorkHours:
        Number.isFinite(parsedHours) && parsedHours >= 20 && parsedHours <= 400
          ? parsedHours
          : profile.monthlyWorkHours,
      savingsGoalName: goalNameDraft.trim() || profile.savingsGoalName,
      savingsGoalTargetInr:
        Number.isFinite(parsedTarget) && parsedTarget >= 1000
          ? parsedTarget
          : profile.savingsGoalTargetInr,
    });
    setSavedBaseline(true);
    window.setTimeout(() => setSavedBaseline(false), 1800);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="rupiya-settings-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rupiya-settings-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-7"
        >
          {/* Blurred Full-Screen Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-md"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* 85% Viewport Settings Surface */}
          <motion.div
            data-lenis-prevent
            initial={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={
              reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }
            }
            transition={reduceMotion ? { duration: 0.12 } : MODAL_SPRING}
            className="relative z-10 flex flex-col md:flex-row w-[94vw] h-[88vh] sm:w-[86vw] sm:h-[84vh] max-w-[1220px] rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_28px_80px_rgba(0,0,0,0.42)] overflow-hidden"
          >
            {/* Left Sidebar Navigation (Desktop) / Top Header Bar (Mobile) */}
            <aside className="shrink-0 md:w-56 border-b md:border-b-0 md:border-r border-[var(--border-hairline)] bg-[var(--bg-well)]/55 p-4 sm:p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="rupiya-settings-title"
                  className="font-display text-[19px] font-semibold tracking-tight text-[var(--ink-primary)]"
                >
                  Settings
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close settings"
                  className="md:hidden h-8 w-8 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.8} />
                </button>
              </div>

              <nav
                aria-label="Settings sections"
                className="flex md:flex-col gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => setSection("appearance")}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors cursor-pointer ${
                    section === "appearance"
                      ? "bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] border border-[var(--border-hairline)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]/60 border border-transparent"
                  }`}
                >
                  <Palette className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>Appearance</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSection("general")}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors cursor-pointer ${
                    section === "general"
                      ? "bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] border border-[var(--border-hairline)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]/60 border border-transparent"
                  }`}
                >
                  <SlidersHorizontal
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.75}
                  />
                  <span>General</span>
                </button>
              </nav>
            </aside>

            {/* Right Main Content Area */}
            <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
              {/* Desktop Top Close Strip */}
              <div className="hidden md:flex items-center justify-between px-7 py-4 border-b border-[var(--border-hairline)] shrink-0">
                <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">
                  {section === "appearance" ? "Appearance" : "General"}
                </h3>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close settings"
                  className="h-8 w-8 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.8} />
                </button>
              </div>

              {/* Scrollable Body */}
              <div
                data-lenis-prevent
                className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-8"
              >
                {section === "appearance" ? (
                  <>
                    {/* 1. Color Scheme */}
                    <section className="space-y-3">
                      <h4 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                        Color scheme
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        {SCHEME_OPTIONS.map((option) => {
                          const selected = scheme === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={(event) => {
                                setScheme(option.id);
                                applyColorScheme(
                                  option.id,
                                  event.currentTarget
                                );
                              }}
                              className={`group rounded-2xl border p-2.5 text-center transition-all cursor-pointer bg-[var(--bg-surface-elevated)] ${
                                selected
                                  ? "border-[var(--dock-pill)] ring-2 ring-[var(--dock-pill)]/35"
                                  : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                              }`}
                            >
                              <SchemeWireframe
                                mode={option.id}
                                palette={activePalette}
                              />
                              <span
                                className={`mt-2.5 block text-[13px] ${
                                  selected
                                    ? "font-semibold text-[var(--ink-primary)]"
                                    : "font-medium text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]"
                                }`}
                              >
                                {option.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {/* 2. Themes (T3 Code Dual-Orb Grid) */}
                    <section className="space-y-3">
                      <h4 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                        Themes
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {PALETTE_OPTIONS.map((option) => {
                          const selected = paletteId === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={(event) => {
                                setPaletteId(option.id);
                                applyPalette(option.id, event.currentTarget);
                              }}
                              className={`group relative rounded-2xl border px-4 pt-5 pb-3.5 text-left transition-all cursor-pointer bg-[var(--bg-surface-elevated)] ${
                                selected
                                  ? "border-[var(--dock-pill)] ring-2 ring-[var(--dock-pill)]/35"
                                  : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                              }`}
                            >
                              {/* Dual Gradient Orbs (Light + Dark Preview) */}
                              <div className="flex items-center justify-center gap-4 pb-4">
                                <span
                                  aria-hidden="true"
                                  style={{ background: option.lightOrb }}
                                  className="h-14 w-14 rounded-full border border-black/15 shadow-[inset_0_1px_2px_rgba(255,255,255,0.45),0_6px_14px_rgba(0,0,0,0.16)] transition-transform duration-200 group-hover:scale-[1.04]"
                                />
                                <span
                                  aria-hidden="true"
                                  style={{ background: option.darkOrb }}
                                  className="h-14 w-14 rounded-full border border-white/15 shadow-[inset_0_1px_2px_rgba(255,255,255,0.22),0_6px_14px_rgba(0,0,0,0.28)] transition-transform duration-200 group-hover:scale-[1.04]"
                                />
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[13.5px] ${
                                    selected
                                      ? "font-semibold text-[var(--ink-primary)]"
                                      : "font-medium text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]"
                                  }`}
                                >
                                  {option.label}
                                </span>
                                {selected && (
                                  <span className="h-5 w-5 rounded-full bg-[var(--dock-pill)] text-[var(--dock-ink)] inline-flex items-center justify-center shrink-0">
                                    <Check className="h-3 w-3" strokeWidth={2.5} />
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {/* 3. Interface — Screen Width */}
                    <section className="space-y-3">
                      <div>
                        <h4 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                          Interface
                        </h4>
                        <p className="mt-0.5 text-[12.5px] text-[var(--ink-muted)]">
                          Choose how much screen width Rupiya occupies on
                          desktop.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        {WIDTH_OPTIONS.map((option) => {
                          const selected = widthMode === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                setWidthMode(option.id);
                                applyContentWidth(option.id);
                              }}
                              className={`group rounded-2xl border p-2.5 text-left transition-all cursor-pointer bg-[var(--bg-surface-elevated)] ${
                                selected
                                  ? "border-[var(--dock-pill)] ring-2 ring-[var(--dock-pill)]/35"
                                  : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                              }`}
                            >
                              <WidthWireframe width={option.id} />
                              <div className="mt-2.5 flex items-center justify-between gap-2 px-1">
                                <div>
                                  <span
                                    className={`block text-[13px] ${
                                      selected
                                        ? "font-semibold text-[var(--ink-primary)]"
                                        : "font-medium text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]"
                                    }`}
                                  >
                                    {option.label}
                                  </span>
                                  <span className="block text-[11.5px] text-[var(--ink-muted)]">
                                    {option.hint}
                                  </span>
                                </div>
                                {selected && (
                                  <span className="h-5 w-5 rounded-full bg-[var(--dock-pill)] text-[var(--dock-ink)] inline-flex items-center justify-center shrink-0">
                                    <Check className="h-3 w-3" strokeWidth={2.5} />
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  </>
                ) : (
                  /* General Section: Language + Financial Baseline */
                  <div className="space-y-7 max-w-xl">
                    <section className="space-y-2.5">
                      <h4 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                        Language
                      </h4>
                      <select
                        aria-label="Display language"
                        value={language}
                        onChange={(event) =>
                          setLanguage(event.target.value as IndianLanguageCode)
                        }
                        className="w-full sm:w-72 h-10 px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[13.5px] font-medium text-[var(--ink-primary)] focus:outline-none focus:border-[var(--border-strong)] cursor-pointer"
                      >
                        {SUPPORTED_LANGUAGES.map((lang) => (
                          <option
                            key={lang.code}
                            value={lang.code}
                            className="bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                          >
                            {lang.nativeName} ({lang.name})
                          </option>
                        ))}
                      </select>
                    </section>

                    <form
                      onSubmit={handleSaveBaseline}
                      className="space-y-4 pt-2 border-t border-[var(--border-hairline)]"
                    >
                      <div>
                        <h4 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                          Income & savings baseline
                        </h4>
                        <p className="mt-0.5 text-[12.5px] text-[var(--ink-muted)]">
                          Used to convert purchases into work hours and goal
                          delays.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <label className="space-y-1.5">
                          <span className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                            Monthly income (₹)
                          </span>
                          <input
                            type="number"
                            min={5000}
                            step={1000}
                            value={incomeDraft}
                            onChange={(e) => setIncomeDraft(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[13.5px] tabular-nums text-[var(--ink-primary)] focus:outline-none focus:border-[var(--border-strong)]"
                          />
                        </label>

                        <label className="space-y-1.5">
                          <span className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                            Work hours / month
                          </span>
                          <input
                            type="number"
                            min={20}
                            max={400}
                            value={hoursDraft}
                            onChange={(e) => setHoursDraft(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[13.5px] tabular-nums text-[var(--ink-primary)] focus:outline-none focus:border-[var(--border-strong)]"
                          />
                        </label>

                        <label className="space-y-1.5">
                          <span className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                            Primary savings goal
                          </span>
                          <input
                            type="text"
                            value={goalNameDraft}
                            onChange={(e) => setGoalNameDraft(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[13.5px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--border-strong)]"
                          />
                        </label>

                        <label className="space-y-1.5">
                          <span className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                            Goal target (₹)
                          </span>
                          <input
                            type="number"
                            min={1000}
                            step={5000}
                            value={goalTargetDraft}
                            onChange={(e) => setGoalTargetDraft(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] text-[13.5px] tabular-nums text-[var(--ink-primary)] focus:outline-none focus:border-[var(--border-strong)]"
                          />
                        </label>
                      </div>

                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="submit"
                          className="btn-lift btn-lift-primary h-9.5 px-4 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[13px] font-semibold inline-flex items-center justify-center cursor-pointer"
                        >
                          <LiftText>Save baseline</LiftText>
                        </button>
                        {savedBaseline && (
                          <span className="text-[12.5px] font-medium text-[var(--safe)]">
                            Saved
                          </span>
                        )}
                      </div>
                    </form>

                    {/* Firewall Conversation & Rebuttal Preferences */}
                    <section className="space-y-4 pt-5 border-t border-[var(--border-hairline)]">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h4 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                            Firewall conversation &amp; rebuttal style
                          </h4>
                          <p className="mt-0.5 text-[12.5px] text-[var(--ink-muted)]">
                            Your preferences auto-assign your Firewall voice and
                            shape how Rupiya pushes back.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={handleReopenSetup}
                          className="h-8 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.85} />
                          <span>Re-run setup</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        <span className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                          What actually stops you from an impulse buy?
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {DISCUSSION_STYLE_OPTIONS.map((option) => {
                            const active = currentDiscussionStyle === option.id;
                            return (
                              <button
                                key={option.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => handleDiscussionChange(option.id)}
                                className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                                    : "bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                                }`}
                              >
                                <div className="text-[12.5px] font-semibold">
                                  {option.label}
                                </div>
                                <div
                                  className={`mt-0.5 text-[11px] leading-snug ${
                                    active
                                      ? "text-[var(--btn-primary-ink)]/80"
                                      : "text-[var(--ink-muted)]"
                                  }`}
                                >
                                  {option.shortLabel}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <span className="block text-[12px] font-medium text-[var(--ink-secondary)]">
                          How should Rupiya rebut excuses?
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {REBUTTAL_STYLE_OPTIONS.map((option) => {
                            const active = currentRebuttalStyle === option.id;
                            return (
                              <button
                                key={option.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => handleRebuttalChange(option.id)}
                                className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                                    : "bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                                }`}
                              >
                                <div className="text-[12.5px] font-semibold">
                                  {option.label}
                                </div>
                                <div
                                  className={`mt-0.5 text-[11px] leading-snug ${
                                    active
                                      ? "text-[var(--btn-primary-ink)]/80"
                                      : "text-[var(--ink-muted)]"
                                  }`}
                                >
                                  {option.shortLabel}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[12.5px] text-[var(--ink-secondary)]">
                            {profile.personaManuallyOverridden
                              ? "Custom voice:"
                              : "Auto-assigned voice:"}{" "}
                            <span className="font-semibold text-[var(--ink-primary)]">
                              {activePersonaConfig.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setShowVoiceOverride((prev) => !prev)
                            }
                            className="text-[11.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                          >
                            {showVoiceOverride ? "Hide" : "Override voice"}
                          </button>
                        </div>

                        {showVoiceOverride && (
                          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap gap-1.5">
                            {FIREWALL_PERSONAS.map((persona) => {
                              const selected = effectivePersona === persona.id;
                              return (
                                <button
                                  key={persona.id}
                                  type="button"
                                  onClick={() =>
                                    handleManualPersonaSelect(persona.id)
                                  }
                                  className={`h-8 px-3 rounded-full border text-[12px] font-medium transition-colors cursor-pointer ${
                                    selected
                                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                                      : "bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:text-[var(--ink-primary)]"
                                  }`}
                                >
                                  {persona.name}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
