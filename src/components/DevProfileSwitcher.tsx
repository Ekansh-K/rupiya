"use client";

import React, { useEffect, useState } from "react";
import { Check, RotateCcw, Sparkles, User, Users, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useChupkeSe, type DevProfileId } from "@/lib/store";

const IS_DEV = process.env.NODE_ENV === "development";

/**
 * Strictly dev-server-only hidden profile switcher.
 * Renders NOTHING in the UI until `Tab` is pressed on the page (works on both desktop & mobile).
 * Completely disabled and stripped out in production (`NODE_ENV !== "development"`).
 */
export function DevProfileSwitcher() {
  if (!IS_DEV) return null;
  return <DevProfileSwitcherInner />;
}

function DevProfileSwitcherInner() {
  const {
    activeProfileId,
    switchDevProfile,
    resetDemoData,
    resetFreshProfile,
    leaks,
    familyEntries,
    cooldowns,
  } = useChupkeSe();

  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
        return;
      }

      if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isEditingField =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        Boolean(target?.isContentEditable);

      if (isEditingField) return;

      event.preventDefault();
      setOpen((prev) => !prev);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const handleSelect = (profileId: DevProfileId) => {
    switchDevProfile(profileId);
    setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Dev Profile Switcher"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ type: "spring", stiffness: 440, damping: 32 }}
            className="relative z-10 w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-[0_20px_50px_rgba(17,26,21,0.38)]"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 items-center gap-1 rounded-full bg-[var(--prism-bg)] border border-[var(--prism-border)] px-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--prism)]">
                  <Sparkles className="h-3 w-3" strokeWidth={1.8} />
                  Dev Only
                </span>
                <span className="text-[14px] font-semibold text-[var(--ink-primary)]">
                  Switch Profile
                </span>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close switcher"
                className="h-7 w-7 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.8} />
              </button>
            </div>

            <div className="mt-3 space-y-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => handleSelect("demo")}
                className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                  activeProfileId === "demo"
                    ? "border-[var(--border-strong)] bg-[var(--safe-bg)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-9 w-9 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] inline-flex items-center justify-center shrink-0">
                    <Users className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                      Demo Household
                    </div>
                    <div className="text-[11.5px] text-[var(--ink-muted)] truncate">
                      Seeded leaks, family, cooldowns &amp; returns
                    </div>
                  </div>
                </div>
                {activeProfileId === "demo" && (
                  <Check className="h-4 w-4 text-[var(--safe)] shrink-0" strokeWidth={2.2} />
                )}
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => handleSelect("fresh")}
                className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                  activeProfileId === "fresh"
                    ? "border-[var(--border-strong)] bg-[var(--safe-bg)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-9 w-9 rounded-full bg-[var(--bg-well)] border border-[var(--border-hairline)] text-[var(--ink-primary)] inline-flex items-center justify-center shrink-0">
                    <User className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                      New User (Empty)
                    </div>
                    <div className="text-[11.5px] text-[var(--ink-muted)] truncate">
                      Blank slate — 0 leaks, 0 family, ₹0 rescued
                    </div>
                  </div>
                </div>
                {activeProfileId === "fresh" && (
                  <Check className="h-4 w-4 text-[var(--safe)] shrink-0" strokeWidth={2.2} />
                )}
              </motion.button>
            </div>

            <div className="mt-3 pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)]">
              <span className="tabular-nums">
                {leaks.length} leaks · {familyEntries.length} family · {cooldowns.length} holds
              </span>

              <button
                type="button"
                onClick={() => {
                  if (activeProfileId === "fresh") {
                    resetFreshProfile();
                  } else {
                    resetDemoData();
                  }
                  setOpen(false);
                }}
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.8} />
                <span>Reset current</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
