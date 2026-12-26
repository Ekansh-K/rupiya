import React from "react";

interface RupiyaLogoProps {
  variant?: "crest" | "jade";
  size?: number;
  className?: string;
}

/**
 * Canonical Rupiya Sculpted Jade Ribbon ₹ emblem (Option 1).
 */
export function RupiyaLogo({
  size = 34,
  className = "",
}: RupiyaLogoProps) {
  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[26%] bg-[#16221B] shadow-[inset_0_0_0_1px_rgba(163,177,138,0.28)] ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/rupiya-logo-jade.png"
        alt="Rupiya"
        width={size}
        height={size}
        className="h-full w-full object-cover select-none"
        draggable={false}
      />
    </span>
  );
}
