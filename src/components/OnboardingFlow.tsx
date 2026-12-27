"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  LayoutGrid,
  MessageSquareText,
  ScanLine,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { RupiyaLogo } from "@/components/RupiyaLogo";
import { LiftText } from "@/components/LiftText";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  calcWorkHours,
  DISCUSSION_STYLE_OPTIONS,
  FIREWALL_PERSONAS,
  formatINR,
  getPersonaConfig,
  REBUTTAL_STYLE_OPTIONS,
  resolveFirewallPersonaFromPreferences,
} from "@/lib/finance";
import { useChupkeSe } from "@/lib/store";
import {
  SUPPORTED_LANGUAGES,
  type FirewallDiscussionStyle,
  type FirewallPersonaId,
  type FirewallRebuttalStyle,
} from "@/types/chupkese";

type OnboardingStep = 1 | 2 | 3 | 4;

const INCOME_PRESETS = [
  { label: "₹40,000", value: 40000 },
  { label: "₹75,000", value: 75000 },
  { label: "₹1,20,000", value: 120000 },
  { label: "₹2,00,000", value: 200000 },
] as const;

const GOAL_PRESETS = ["Emergency Fund", "Travel", "Home", "Invest"] as const;

const SAMPLE_SPEND_INR = 4200;

const STEP_EASE = [0.22, 1, 0.36, 1] as const;

interface ActionDestination {
  id: "xray" | "firewall" | "dashboard";
  title: string;
  subtitle: string;
  href: string | null;
  icon: typeof ScanLine;
  accent: "primary" | "warn" | "neutral";
}

const ACTION_CARDS: ActionDestination[] = [
  {
    id: "xray",
    title: "Scan your first bill",
    subtitle: "PDF statement, checkout photo, or UPI SMS",
    href: "/xray",
    icon: ScanLine,
    accent: "primary",
  },
  {
    id: "firewall",
    title: "Check a purchase",
    subtitle: "Debate an impulse buy before paying",
    href: "/firewall",
    icon: ShieldAlert,
    accent: "warn",
  },
  {
    id: "dashboard",
    title: "Open dashboard",
    subtitle: "Explore empty Overview",
    href: null,
    icon: LayoutGrid,
    accent: "neutral",
  },
];

function getActionBadgeClasses(accent: ActionDestination["accent"]): string {
  switch (accent) {
    case "primary":
      return "bg-[var(--safe-bg)] text-[var(--safe)] border-[var(--safe-border)]";
    case "warn":
      return "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn-border)]";
    case "neutral":
      return "bg-[var(--bg-well)] text-[var(--ink-secondary)] border-[var(--border-hairline)]";
  }
}

export function OnboardingFlow() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { language, setLanguage, profile, completeOnboarding } = useChupkeSe();

  const [step, setStep] = useState<OnboardingStep>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [selectedIncome, setSelectedIncome] = useState<number>(
    profile.monthlyIncomeInr || 75000
  );
  const [customIncomeInput, setCustomIncomeInput] = useState<string>("");
  const [selectedGoal, setSelectedGoal] = useState<string>(
    GOAL_PRESETS.includes(
      profile.savingsGoalName as (typeof GOAL_PRESETS)[number]
    )
      ? profile.savingsGoalName
      : "Emergency Fund"
  );
  const [discussionStyle, setDiscussionStyle] =
    useState<FirewallDiscussionStyle>(
      profile.discussionStyle ?? "firm_disapproval"
    );
  const [rebuttalStyle, setRebuttalStyle] = useState<FirewallRebuttalStyle>(
    profile.rebuttalStyle ?? "challenge_excuses"
  );
  const [manualPersonaOverride, setManualPersonaOverride] =
    useState<FirewallPersonaId | null>(
      profile.personaManuallyOverridden && profile.preferredPersona
        ? profile.preferredPersona
        : null
    );
  const [showVoiceOverride, setShowVoiceOverride] = useState(false);

  const autoMatchedPersona = resolveFirewallPersonaFromPreferences(
    discussionStyle,
    rebuttalStyle
  );
  const effectivePersona = manualPersonaOverride ?? autoMatchedPersona;
  const matchedPersonaConfig = getPersonaConfig(effectivePersona);
  const activeDiscussionOption =
    DISCUSSION_STYLE_OPTIONS.find((opt) => opt.id === discussionStyle) ??
    DISCUSSION_STYLE_OPTIONS[0];
  const activeRebuttalOption =
    REBUTTAL_STYLE_OPTIONS.find((opt) => opt.id === rebuttalStyle) ??
    REBUTTAL_STYLE_OPTIONS[0];

  const parsedCustomIncome = customIncomeInput.trim()
    ? Number(customIncomeInput.replace(/[^\d]/g, ""))
    : 0;
  const isUsingCustomIncome =
    Number.isFinite(parsedCustomIncome) && parsedCustomIncome >= 1000;
  const effectiveIncome = isUsingCustomIncome
    ? Math.min(parsedCustomIncome, 100000000)
    : selectedIncome;

  const sampleWorkHours = calcWorkHours(
    SAMPLE_SPEND_INR,
    effectiveIncome,
    profile.monthlyWorkHours
  );

  const activeLang =
    SUPPORTED_LANGUAGES.find((item) => item.code === language) ??
    SUPPORTED_LANGUAGES[0];

  const goToStep = (next: OnboardingStep) => {
    setDirection(next >= step ? 1 : -1);
    setStep(next);
  };

  const handleCustomIncomeChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const digitsOnly = event.target.value.replace(/[^\d]/g, "").slice(0, 8);
    setCustomIncomeInput(digitsOnly);
  };

  const handleSelectIncomePreset = (value: number) => {
    setSelectedIncome(value);
    setCustomIncomeInput("");
  };

  const handleSelectDiscussionStyle = (nextStyle: FirewallDiscussionStyle) => {
    setDiscussionStyle(nextStyle);
    setManualPersonaOverride(null);
  };

  const handleFinishAction = (href: string | null) => {
    completeOnboarding({
      monthlyIncomeInr: effectiveIncome,
      savingsGoalName: selectedGoal,
      discussionStyle,
      rebuttalStyle,
      preferredPersona: effectivePersona,
      personaManuallyOverridden: Boolean(manualPersonaOverride),
    });
    if (href) {
      router.push(href);
    }
  };

  const slideOffset = reduceMotion ? 0 : 22;
  const stepVariants = {
    enter: (dir: number) => ({
      opacity: 0,
      x: dir * slideOffset,
    }),
    center: {
      opacity: 1,
      x: 0,
    },
    exit: (dir: number) => ({
      opacity: 0,
      x: dir * -slideOffset,
    }),
  };

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 sm:px-6 py-5 pb-safe bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors">
      {/* Top Bar */}
      <header className="max-w-2xl w-full mx-auto flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2.5 select-none">
          <RupiyaLogo size={32} />
          <span className="font-display text-lg font-semibold tracking-tight text-[var(--ink-primary)] leading-none">
            Rupiya
          </span>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => completeOnboarding()}
            className="h-9 px-3 rounded-full text-[13px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
          >
            Skip
          </button>
        </div>
      </header>

      {/* Center Stage */}
      <main className="max-w-lg w-full mx-auto my-auto py-6">
        {/* Minimal 4-Segment Progress Indicator */}
        <div className="mb-7 space-y-2.5">
          <div className="flex items-center justify-between text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
            <span>Step {step} of 4</span>
            <span>
              {step === 1
                ? "Language"
                : step === 2
                  ? "Baseline"
                  : step === 3
                    ? "Voice style"
                    : "Ready"}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Setup progress"
            aria-valuemin={1}
            aria-valuemax={4}
            aria-valuenow={step}
            className="grid grid-cols-4 gap-2"
          >
            {([1, 2, 3, 4] as const).map((segment) => {
              const filled = segment <= step;
              return (
                <div
                  key={segment}
                  className="h-1.5 rounded-full bg-[var(--bg-well)] overflow-hidden"
                >
                  <motion.div
                    initial={false}
                    animate={{ scaleX: filled ? 1 : 0 }}
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : { duration: 0.34, ease: STEP_EASE }
                    }
                    style={{ transformOrigin: "left center" }}
                    className="h-full w-full rounded-full bg-[var(--btn-primary-bg)]"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Step Content with Smooth Slide Transitions */}
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          {step === 1 && (
            <motion.section
              key="step-1"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              aria-label="Choose language"
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { duration: 0.24, ease: STEP_EASE }
              }
            >
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)] leading-[1.15]">
                Keep more of what you earn.
              </h1>
              <p className="mt-2.5 text-[14.5px] sm:text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                Pick your language. Rupiya reads bills and calls out hidden fees
                in it.
              </p>

              <div
                role="radiogroup"
                aria-label="Preferred language"
                className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-2.5"
              >
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const active = language === lang.code;
                  return (
                    <motion.button
                      key={lang.code}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                      onClick={() => setLanguage(lang.code)}
                      className={`group relative rounded-[14px] border px-3.5 py-3 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
                        active
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)] shadow-xs"
                          : "btn-lift btn-lift-surface bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-hairline)]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[14.5px] font-semibold leading-snug truncate">
                          {lang.nativeName}
                        </span>
                        {active && (
                          <span className="mt-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-current/15 shrink-0">
                            <Check className="h-3 w-3" strokeWidth={2.4} />
                          </span>
                        )}
                      </div>
                      <div
                        className={`mt-0.5 text-[11.5px] truncate ${
                          active
                            ? "text-[var(--btn-primary-ink)]/75"
                            : "btn-lift-sub text-[var(--ink-muted)]"
                        }`}
                      >
                        {lang.name}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.section>
          )}

          {step === 2 && (
            <motion.section
              key="step-2"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              aria-label="Set monthly baseline"
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { duration: 0.24, ease: STEP_EASE }
              }
            >
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)] leading-[1.15]">
                Set your baseline.
              </h1>
              <p className="mt-2.5 text-[14.5px] sm:text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                Used locally to turn every price into work hours and 10-year SIP
                impact.
              </p>

              <div className="mt-6 space-y-5">
                {/* Monthly Income */}
                <div className="space-y-2.5">
                  <div className="text-[12.5px] font-semibold text-[var(--ink-secondary)]">
                    Monthly Income
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {INCOME_PRESETS.map((chip) => {
                      const active =
                        !isUsingCustomIncome && selectedIncome === chip.value;
                      return (
                        <motion.button
                          key={chip.value}
                          type="button"
                          aria-pressed={active}
                          whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                          onClick={() => handleSelectIncomePreset(chip.value)}
                          className={`h-11 rounded-[12px] border px-3 text-[13.5px] font-semibold tabular-nums cursor-pointer ${
                            active
                              ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                              : "btn-lift btn-lift-surface bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-hairline)]"
                          }`}
                        >
                          <span>{chip.label}</span>
                        </motion.button>
                      );
                    })}
                  </div>

                  <label className="flex items-center gap-2 h-11 rounded-[12px] border border-[var(--border-hairline)] focus-within:border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 transition-colors">
                    <span className="text-[14px] font-semibold text-[var(--ink-muted)] select-none">
                      ₹
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Custom monthly income in rupees"
                      value={customIncomeInput}
                      onChange={handleCustomIncomeChange}
                      placeholder="Custom monthly amount (optional)"
                      className="w-full bg-transparent text-[14px] font-medium tabular-nums text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                    />
                    {isUsingCustomIncome && (
                      <span className="text-[11.5px] font-medium text-[var(--safe)] shrink-0">
                        Active
                      </span>
                    )}
                  </label>
                </div>

                {/* Primary Goal */}
                <div className="space-y-2.5">
                  <div className="text-[12.5px] font-semibold text-[var(--ink-secondary)]">
                    Primary Goal
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {GOAL_PRESETS.map((goal) => {
                      const active = selectedGoal === goal;
                      return (
                        <motion.button
                          key={goal}
                          type="button"
                          aria-pressed={active}
                          whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                          onClick={() => setSelectedGoal(goal)}
                          className={`h-11 rounded-[12px] border px-3 text-[13px] font-semibold cursor-pointer ${
                            active
                              ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                              : "btn-lift btn-lift-surface bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-hairline)]"
                          }`}
                        >
                          <span>{goal}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                {/* Live 1-line Feedback Pill */}
                <div className="rounded-[12px] bg-[var(--safe-bg)] border border-[var(--safe-border)] px-3.5 py-2.5 flex items-center gap-2.5 text-[12.5px] sm:text-[13px] text-[var(--safe)] font-medium tabular-nums">
                  <Clock className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                  <span>
                    At {formatINR(effectiveIncome)}/mo, a{" "}
                    {formatINR(SAMPLE_SPEND_INR)} spend = {sampleWorkHours}{" "}
                    hours of work
                  </span>
                </div>
              </div>
            </motion.section>
          )}

          {step === 3 && (
            <motion.section
              key="step-3"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              aria-label="Choose Firewall conversation style"
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { duration: 0.24, ease: STEP_EASE }
              }
            >
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[var(--ink-primary)] leading-[1.15]">
                How should Rupiya push back?
              </h1>
              <p className="mt-2.5 text-[14.5px] sm:text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                Tell us how you like to debate impulse buys. We&apos;ll
                auto-assign the right Firewall voice and rebuttal style.
              </p>

              <div className="mt-5 space-y-5">
                {/* Q1: Discussion Style */}
                <div className="space-y-2">
                  <div className="text-[12.5px] font-semibold text-[var(--ink-secondary)]">
                    When you&apos;re tempted to spend, what actually stops you?
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Impulse discussion style"
                    className="space-y-2"
                  >
                    {DISCUSSION_STYLE_OPTIONS.map((option) => {
                      const active = discussionStyle === option.id;
                      return (
                        <motion.button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                          onClick={() => handleSelectDiscussionStyle(option.id)}
                          className={`w-full rounded-[14px] border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)] shadow-xs"
                              : "btn-lift btn-lift-surface bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-hairline)]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold leading-snug">
                              {option.label}
                            </span>
                            {active && (
                              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-current/15 shrink-0">
                                <Check className="h-3 w-3" strokeWidth={2.4} />
                              </span>
                            )}
                          </div>
                          <div
                            className={`mt-0.5 text-[12px] leading-snug ${
                              active
                                ? "text-[var(--btn-primary-ink)]/80"
                                : "btn-lift-sub text-[var(--ink-muted)]"
                            }`}
                          >
                            {option.description}
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                {/* Q2: Rebuttal Style */}
                <div className="space-y-2">
                  <div className="text-[12.5px] font-semibold text-[var(--ink-secondary)]">
                    If you make excuses in a debate, how should it reply?
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Firewall rebuttal style"
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    {REBUTTAL_STYLE_OPTIONS.map((option) => {
                      const active = rebuttalStyle === option.id;
                      return (
                        <motion.button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                          onClick={() => setRebuttalStyle(option.id)}
                          className={`rounded-[12px] border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                              : "btn-lift btn-lift-surface bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-hairline)]"
                          }`}
                        >
                          <div className="text-[13px] font-semibold leading-snug">
                            {option.label}
                          </div>
                          <div
                            className={`mt-0.5 text-[11px] leading-snug ${
                              active
                                ? "text-[var(--btn-primary-ink)]/75"
                                : "btn-lift-sub text-[var(--ink-muted)]"
                            }`}
                          >
                            {option.shortLabel}
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                {/* Auto-Assigned Voice Match Card with Subtle Side Override */}
                <div className="rounded-[14px] bg-[var(--safe-bg)] border border-[var(--safe-border)] p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="mt-0.5 inline-flex h-7 w-7 rounded-full bg-[var(--safe)]/12 text-[var(--safe)] items-center justify-center shrink-0">
                        <MessageSquareText className="h-3.5 w-3.5" strokeWidth={1.9} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-primary)]">
                          <span>
                            {manualPersonaOverride
                              ? "Selected voice:"
                              : "Auto-assigned voice:"}{" "}
                            {matchedPersonaConfig.name}
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-surface)]/80 border border-[var(--safe-border)] text-[var(--safe)]">
                            {activeRebuttalOption.shortLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
                          &ldquo;{matchedPersonaConfig.sampleQuote}&rdquo;
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowVoiceOverride((prev) => !prev)}
                      className="h-7 px-2.5 rounded-full border border-[var(--safe-border)] bg-[var(--bg-surface)]/75 hover:bg-[var(--bg-surface)] text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3 w-3" strokeWidth={1.9} />
                      <span>{showVoiceOverride ? "Done" : "Change"}</span>
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {showVoiceOverride && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden"
                      >
                        <div className="pt-2 border-t border-[var(--safe-border)]/70 flex flex-wrap items-center gap-1.5">
                          {FIREWALL_PERSONAS.map((persona) => {
                            const selected = effectivePersona === persona.id;
                            return (
                              <button
                                key={persona.id}
                                type="button"
                                onClick={() =>
                                  setManualPersonaOverride(
                                    persona.id === autoMatchedPersona
                                      ? null
                                      : persona.id
                                  )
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
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.section>
          )}

          {step === 4 && (
            <motion.section
              key="step-4"
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              aria-label="Ready to start"
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { duration: 0.24, ease: STEP_EASE }
              }
              className="space-y-4"
            >
              {/* Dark Forest Hero Card with Engraved ₹ Watermark */}
              <div className="forest-dark-card p-6 sm:p-7">
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[var(--hero-ink)] leading-[1.15]">
                  You&apos;re ready.
                </h1>

                <div className="mt-4 inline-flex flex-wrap items-center gap-1.5 rounded-full bg-white/10 border border-[var(--hero-border)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--hero-muted)] tabular-nums">
                  <span>{activeLang.nativeName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatINR(effectiveIncome)}/mo</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedGoal}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {matchedPersonaConfig.name} ({activeDiscussionOption.shortLabel})
                  </span>
                </div>
              </div>

              {/* 3 Clean Action Cards */}
              <div className="space-y-2.5">
                {ACTION_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <motion.button
                      key={card.id}
                      type="button"
                      whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                      onClick={() => handleFinishAction(card.href)}
                      className="btn-lift btn-lift-surface group w-full editorial-card p-4 flex items-center justify-between gap-3.5 text-left text-[var(--ink-primary)] cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span
                          className={`h-10 w-10 rounded-[12px] border inline-flex items-center justify-center shrink-0 ${getActionBadgeClasses(
                            card.accent
                          )}`}
                        >
                          <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-semibold leading-snug">
                            {card.title}
                          </div>
                          <div className="btn-lift-sub mt-0.5 text-[12.5px] text-[var(--ink-muted)] truncate">
                            {card.subtitle}
                          </div>
                        </div>
                      </div>

                      <ArrowRight
                        className="btn-lift-sub h-4 w-4 text-[var(--ink-muted)] group-hover:translate-x-0.5 transition-all shrink-0"
                        strokeWidth={1.85}
                      />
                    </motion.button>
                  );
                })}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Navigation Bar */}
      <footer className="max-w-lg w-full mx-auto pt-4">
        {step < 4 ? (
          <div className="flex items-center justify-between gap-3">
            {step > 1 ? (
              <motion.button
                type="button"
                whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                onClick={() => goToStep((step - 1) as OnboardingStep)}
                className="btn-lift btn-lift-surface min-h-[48px] px-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] text-[14px] font-semibold inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <LiftText>
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.85} />
                  <span>Back</span>
                </LiftText>
              </motion.button>
            ) : (
              <div className="hidden sm:block" aria-hidden="true" />
            )}

            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.985 }}
              onClick={() => goToStep((step + 1) as OnboardingStep)}
              className={`btn-lift btn-lift-primary min-h-[48px] px-6 rounded-[12px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[14.5px] font-semibold inline-flex items-center justify-center cursor-pointer ${
                step === 1
                  ? "w-full sm:w-auto sm:min-w-[172px]"
                  : "flex-1 sm:flex-none sm:min-w-[172px]"
              }`}
            >
              <LiftText>
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </LiftText>
            </motion.button>
          </div>
        ) : (
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => goToStep(3)}
              className="h-10 px-2 rounded-lg text-[13px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.85} />
              <span>Adjust voice style</span>
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
