"use client";

import React, { useEffect, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

export function revealTheme(origin: HTMLElement | null, applyTheme: () => void) {
  const root = document.documentElement;
  const doc = document as DocumentWithViewTransition;
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  if (!doc.startViewTransition || prefersReducedMotion) {
    applyTheme();
    return;
  }

  const rect = origin?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  root.style.setProperty("--theme-x", `${Math.round(x)}px`);
  root.style.setProperty("--theme-y", `${Math.round(y)}px`);
  root.style.setProperty("--theme-r", `${Math.ceil(maxRadius)}px`);
  root.classList.add("theme-transitioning");

  const transition = doc.startViewTransition(() => {
    applyTheme();
  });

  transition.finished.finally(() => {
    root.classList.remove("theme-transitioning");
  });
}

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = "" }: ThemeToggleProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setIsDark(document.documentElement.classList.contains("dark"));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    const root = document.documentElement;

    const applyTheme = () => {
      root.classList.toggle("dark", nextDark);
      setIsDark(nextDark);
      try {
        window.localStorage.setItem("rupiya_theme", nextDark ? "dark" : "light");
      } catch {
        // ignore storage errors
      }
    };

    revealTheme(buttonRef.current, applyTheme);
  };

  return (
    <motion.button
      ref={buttonRef}
      type="button"
      onClick={toggleTheme}
      whileTap={{ scale: 0.9 }}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light mode" : "Dark mode"}
      className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="sun"
            initial={{ rotate: -65, scale: 0.55, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 65, scale: 0.55, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 24 }}
            className="flex items-center justify-center text-[var(--ink-secondary)]"
          >
            <Sun className="h-4 w-4" strokeWidth={1.75} />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={{ rotate: 65, scale: 0.55, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: -65, scale: 0.55, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 24 }}
            className="flex items-center justify-center text-[var(--ink-secondary)]"
          >
            <Moon className="h-4 w-4" strokeWidth={1.75} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
