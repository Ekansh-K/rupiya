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

export type RupiyaPaletteId =
  | "jade"
  | "indigo"
  | "terracotta"
  | "ocean"
  | "ochre"
  | "plum";

export type ColorSchemeMode = "system" | "light" | "dark";
export type ContentWidthMode = "normal" | "wide" | "full";

export interface PaletteOption {
  id: RupiyaPaletteId;
  label: string;
  lightOrb: string;
  darkOrb: string;
  lightPreview: {
    canvas: string;
    surface: string;
    accent: string;
    dock: string;
  };
  darkPreview: {
    canvas: string;
    surface: string;
    accent: string;
    dock: string;
  };
}

export const PALETTE_OPTIONS: readonly PaletteOption[] = [
  {
    id: "jade",
    label: "Forest Jade",
    lightOrb:
      "radial-gradient(circle at 30% 28%, #EAE7DF 0%, #A3B18A 48%, #588157 100%)",
    darkOrb:
      "radial-gradient(circle at 30% 28%, #588157 0%, #224436 52%, #111A15 100%)",
    lightPreview: {
      canvas: "#DAD7CD",
      surface: "#EAE7DF",
      accent: "#588157",
      dock: "#182A21",
    },
    darkPreview: {
      canvas: "#111A15",
      surface: "#19261E",
      accent: "#A3B18A",
      dock: "#121D17",
    },
  },
  {
    id: "indigo",
    label: "Slate Indigo",
    lightOrb:
      "radial-gradient(circle at 30% 28%, #EFF0F5 0%, #A4A8D6 48%, #52559A 100%)",
    darkOrb:
      "radial-gradient(circle at 30% 28%, #6367B2 0%, #2A2D5C 52%, #101220 100%)",
    lightPreview: {
      canvas: "#D7D9E2",
      surface: "#E7E8EF",
      accent: "#52559A",
      dock: "#1D1F40",
    },
    darkPreview: {
      canvas: "#101220",
      surface: "#181B2E",
      accent: "#B5B8E6",
      dock: "#131626",
    },
  },
  {
    id: "terracotta",
    label: "Earth Terracotta",
    lightOrb:
      "radial-gradient(circle at 30% 28%, #F4EFE8 0%, #D9A68B 48%, #8F4A2E 100%)",
    darkOrb:
      "radial-gradient(circle at 30% 28%, #A65938 0%, #592C1B 52%, #19120E 100%)",
    lightPreview: {
      canvas: "#DFD6CC",
      surface: "#EDE7DF",
      accent: "#8F4A2E",
      dock: "#3A1D13",
    },
    darkPreview: {
      canvas: "#19120E",
      surface: "#241A15",
      accent: "#DFB398",
      dock: "#1F1510",
    },
  },
  {
    id: "ocean",
    label: "Coastal Teal",
    lightOrb:
      "radial-gradient(circle at 30% 28%, #EFF4F4 0%, #8CB8BF 48%, #2E6F7A 100%)",
    darkOrb:
      "radial-gradient(circle at 30% 28%, #3E8996 0%, #1B4650 52%, #0E181B 100%)",
    lightPreview: {
      canvas: "#D5DFDF",
      surface: "#E5EDED",
      accent: "#34737F",
      dock: "#132A30",
    },
    darkPreview: {
      canvas: "#0E181B",
      surface: "#152328",
      accent: "#9ECAD0",
      dock: "#101D21",
    },
  },
  {
    id: "ochre",
    label: "Warm Ochre",
    lightOrb:
      "radial-gradient(circle at 30% 28%, #F5F1E7 0%, #D7BC8A 48%, #8F6827 100%)",
    darkOrb:
      "radial-gradient(circle at 30% 28%, #AD8036 0%, #543D16 52%, #18140D 100%)",
    lightPreview: {
      canvas: "#E2DACB",
      surface: "#EFE9DD",
      accent: "#8F6827",
      dock: "#2E2210",
    },
    darkPreview: {
      canvas: "#18140D",
      surface: "#231D13",
      accent: "#DFC391",
      dock: "#1E180F",
    },
  },
  {
    id: "plum",
    label: "Dusk Plum",
    lightOrb:
      "radial-gradient(circle at 30% 28%, #F3F0F5 0%, #C3A4D4 48%, #734A87 100%)",
    darkOrb:
      "radial-gradient(circle at 30% 28%, #8C5DA3 0%, #482B57 52%, #16111A 100%)",
    lightPreview: {
      canvas: "#DDD7DF",
      surface: "#ECE8EE",
      accent: "#734A87",
      dock: "#281730",
    },
    darkPreview: {
      canvas: "#16111A",
      surface: "#201826",
      accent: "#D4B5E6",
      dock: "#1B1320",
    },
  },
];

export const APPEARANCE_EVENT = "rupiya:appearance-change";

const VALID_PALETTES = new Set<RupiyaPaletteId>([
  "jade",
  "indigo",
  "terracotta",
  "ocean",
  "ochre",
  "plum",
]);

export function readColorScheme(): ColorSchemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem("rupiya_theme");
    if (saved === "system" || saved === "dark" || saved === "light") {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function readDocumentPalette(): RupiyaPaletteId {
  if (typeof document === "undefined") return "jade";
  const saved = document.documentElement.dataset.palette as
    | RupiyaPaletteId
    | undefined;
  if (saved && VALID_PALETTES.has(saved)) {
    return saved;
  }
  return "jade";
}

export function readContentWidth(): ContentWidthMode {
  if (typeof document === "undefined") return "normal";
  const saved = document.documentElement.dataset.width;
  if (saved === "wide" || saved === "full" || saved === "normal") {
    return saved;
  }
  return "normal";
}

function notifyAppearanceChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(APPEARANCE_EVENT));
  }
}

export function resolveIsDark(mode: ColorSchemeMode): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyColorScheme(
  mode: ColorSchemeMode,
  origin: HTMLElement | null = null
) {
  const nextDark = resolveIsDark(mode);
  revealTheme(origin, () => {
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      window.localStorage.setItem("rupiya_theme", mode);
    } catch {
      // ignore storage errors
    }
    notifyAppearanceChange();
  });
}

export function applyPalette(
  paletteId: RupiyaPaletteId,
  origin: HTMLElement | null = null
) {
  revealTheme(origin, () => {
    if (paletteId === "jade") {
      delete document.documentElement.dataset.palette;
    } else {
      document.documentElement.dataset.palette = paletteId;
    }
    try {
      window.localStorage.setItem("rupiya_palette", paletteId);
    } catch {
      // ignore storage errors
    }
    notifyAppearanceChange();
  });
}

export function applyContentWidth(width: ContentWidthMode) {
  document.documentElement.dataset.width = width;
  try {
    window.localStorage.setItem("rupiya_width", width);
  } catch {
    // ignore storage errors
  }
  notifyAppearanceChange();
}

export function revealTheme(
  origin: HTMLElement | null,
  applyTheme: () => void
) {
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
    const sync = () => {
      if (!cancelled) {
        setIsDark(document.documentElement.classList.contains("dark"));
      }
    };
    queueMicrotask(sync);

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = () => {
      if (readColorScheme() === "system") {
        document.documentElement.classList.toggle("dark", mediaQuery.matches);
        sync();
      }
    };

    window.addEventListener(APPEARANCE_EVENT, sync);
    mediaQuery.addEventListener("change", handleSystemChange);
    return () => {
      cancelled = true;
      window.removeEventListener(APPEARANCE_EVENT, sync);
      mediaQuery.removeEventListener("change", handleSystemChange);
    };
  }, []);

  const toggleTheme = () => {
    applyColorScheme(isDark ? "light" : "dark", buttonRef.current);
  };

  return (
    <motion.button
      ref={buttonRef}
      type="button"
      onClick={toggleTheme}
      whileTap={{ scale: 0.9 }}
      aria-label={
        isDark ? "Switch to Parchment Light mode" : "Switch to Forest Dark mode"
      }
      title={isDark ? "Light mode" : "Dark mode"}
      className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer ${className}`}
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
