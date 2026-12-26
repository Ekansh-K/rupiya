import React from "react";

export type RupiyaLogoVariant = "botanical" | "crest" | "architectural" | "coin";

interface RupiyaLogoProps {
  variant?: RupiyaLogoVariant;
  size?: number;
  className?: string;
}

/**
 * Handcrafted Rupiya (रुपया) botanical Rupee SVG emblem.
 * Uses the exact Earthy Forest Hues palette (#DAD7CD, #A3B18A, #588157, #3A5A40, #344E41, #16221B)
 * cleanly sculpted without the tiny bottom sprout.
 */
export function RupiyaLogo({
  variant = "crest",
  size = 36,
  className = "",
}: RupiyaLogoProps) {
  if (variant === "botanical") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="Rupiya botanical symbol"
      >
        {/* Top horizontal sage leaf bar */}
        <path
          d="M22 28C25 18 35 14 49 14H98C95 24 88 30 76 30H22Z"
          fill="#A3B18A"
        />
        {/* Mid horizontal moss leaf bar (left segment) */}
        <path
          d="M21 53C24 44 33 40 46 40H96C93 49 86 55 75 55H21Z"
          fill="#588157"
        />
        {/* Shadow overlap where curved stem passes through mid bar */}
        <path
          d="M52 29C67 29 77 38 77 51C77 65 65 75 46 76H29V64H45C57 64 64 58 64 50C64 42 58 35 45 33L52 29Z"
          fill="#344E41"
        />
        {/* Main curved botanical stem */}
        <path
          d="M44 27C65 27 79 37 79 51C79 67 66 78 43 79H27V67H43C57 67 66 60 66 51C66 42 59 35 46 33C42 32 39 30 44 27Z"
          fill="#588157"
        />
        {/* Sculpted diagonal descending leaf leg (clean tapered point, zero sprout) */}
        <path
          d="M27 67H45C50 74 63 87 86 106C72 107 60 102 48 92C38 83 31 76 27 74V67Z"
          fill="#3A5A40"
        />
        {/* Deep pine inner bevel on diagonal leg */}
        <path
          d="M27 74C33 77 41 85 50 93C61 103 73 107 86 106C76 101 66 93 56 84C47 76 38 70 27 70V74Z"
          fill="#344E41"
        />
        {/* Delicate parchment leaf midrib veins (#DAD7CD) */}
        <path
          d="M24 27C35 21 51 21 71 21C81 21 88 19 94 16"
          stroke="#DAD7CD"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M52 22C65 27 73 37 73 50C73 59 68 67 60 72"
          stroke="#DAD7CD"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M29 49C39 46 50 46 61 46M77 47C83 46 88 45 93 42"
          stroke="#DAD7CD"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M40 77C51 84 63 93 77 101"
          stroke="#DAD7CD"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M52 85L57 82M58 90L64 88"
          stroke="#DAD7CD"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (variant === "architectural") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="Rupiya architectural monogram"
      >
        <rect width="120" height="120" rx="28" fill="#16221B" />
        {/* Clean folded ribbon top leaf */}
        <path d="M27 32C27 25 33 20 42 20H93C93 27 87 32 78 32H27Z" fill="#A3B18A" />
        {/* Folded mid bar */}
        <path d="M27 54C27 48 33 43 41 43H89C89 50 83 54 75 54H27Z" fill="#588157" />
        {/* Geometric carved arc */}
        <path
          d="M47 32C64 32 74 40 74 52C74 65 63 73 45 73H29V63H45C56 63 62 59 62 52C62 45 56 41 47 41V32Z"
          fill="#DAD7CD"
        />
        {/* Clean diagonal leaf slash */}
        <path d="M29 64H47L85 100H66L29 64Z" fill="#588157" />
        <path d="M47 64L85 100H75L42 68L47 64Z" fill="#A3B18A" />
      </svg>
    );
  }

  if (variant === "coin") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="Rupiya sovereign coin seal"
      >
        <circle cx="60" cy="60" r="56" fill="#16221B" />
        <circle cx="60" cy="60" r="50" stroke="#3A5A40" strokeWidth="1.5" />
        <circle cx="60" cy="60" r="44" stroke="#A3B18A" strokeWidth="0.9" strokeDasharray="3 4" />
        <g transform="translate(18 16) scale(0.71)">
          <path d="M22 28C25 18 35 14 49 14H98C95 24 88 30 76 30H22Z" fill="#A3B18A" />
          <path d="M21 53C24 44 33 40 46 40H96C93 49 86 55 75 55H21Z" fill="#588157" />
          <path
            d="M44 27C65 27 79 37 79 51C79 67 66 78 43 79H27V67H43C57 67 66 60 66 51C66 42 59 35 46 33C42 32 39 30 44 27Z"
            fill="#588157"
          />
          <path
            d="M27 67H45C50 74 63 87 86 106C72 107 60 102 48 92C38 83 31 76 27 74V67Z"
            fill="#3A5A40"
          />
          <path d="M24 27C35 21 51 21 71 21C81 21 88 19 94 16" stroke="#DAD7CD" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M52 22C65 27 73 37 73 50C73 59 68 67 60 72" stroke="#DAD7CD" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M40 77C51 84 63 93 77 101" stroke="#DAD7CD" strokeWidth="2.3" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  // Default: "crest" — Botanical Leaf ₹ framed in Deep Obsidian Pine squircle (Android & Web icon ready)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Rupiya crest symbol"
    >
      <rect width="120" height="120" rx="28" fill="#16221B" />
      <rect
        x="4.5"
        y="4.5"
        width="111"
        height="111"
        rx="24"
        stroke="#344E41"
        strokeWidth="1.5"
      />
      <g transform="translate(12 10) scale(0.81)">
        {/* Top horizontal sage leaf bar */}
        <path
          d="M22 28C25 18 35 14 49 14H98C95 24 88 30 76 30H22Z"
          fill="#A3B18A"
        />
        {/* Mid horizontal moss leaf bar */}
        <path
          d="M21 53C24 44 33 40 46 40H96C93 49 86 55 75 55H21Z"
          fill="#588157"
        />
        {/* Inner pine shadow depth */}
        <path
          d="M52 29C67 29 77 38 77 51C77 65 65 75 46 76H29V64H45C57 64 64 58 64 50C64 42 58 35 45 33L52 29Z"
          fill="#263A30"
        />
        {/* Curved leaf stem */}
        <path
          d="M44 27C65 27 79 37 79 51C79 67 66 78 43 79H27V67H43C57 67 66 60 66 51C66 42 59 35 46 33C42 32 39 30 44 27Z"
          fill="#588157"
        />
        {/* Sculpted diagonal leaf leg (no tiny sprout) */}
        <path
          d="M27 67H45C50 74 63 87 86 106C72 107 60 102 48 92C38 83 31 76 27 74V67Z"
          fill="#3A5A40"
        />
        <path
          d="M27 74C33 77 41 85 50 93C61 103 73 107 86 106C76 101 66 93 56 84C47 76 38 70 27 70V74Z"
          fill="#344E41"
        />
        {/* Parchment leaf veins */}
        <path
          d="M24 27C35 21 51 21 71 21C81 21 88 19 94 16"
          stroke="#DAD7CD"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <path
          d="M52 22C65 27 73 37 73 50C73 59 68 67 60 72"
          stroke="#DAD7CD"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M29 49C39 46 50 46 61 46M77 47C83 46 88 45 93 42"
          stroke="#DAD7CD"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M40 77C51 84 63 93 77 101"
          stroke="#DAD7CD"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M52 85L57 82M58 90L64 88"
          stroke="#DAD7CD"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
