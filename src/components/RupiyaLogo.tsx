import React from "react";

export type RupiyaLogoVariant = "crest" | "jade" | "botanical";

interface RupiyaLogoProps {
  variant?: RupiyaLogoVariant;
  size?: number;
  className?: string;
}

/**
 * High-detail Rupiya sculpted Rupee emblem.
 * Supports:
 * - "crest" / "jade": Faceted Jade & Botanical Silk Ribbon ₹ (active default)
 * - "botanical": Lush Veined Overlapping Leaf ₹
 */
export function RupiyaLogo({
  variant = "crest",
  size = 34,
  className = "",
}: RupiyaLogoProps) {
  const src =
    variant === "botanical"
      ? "/rupiya-logo-botanical.png"
      : "/rupiya-logo-jade.png";

  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[26%] bg-[#16221B] shadow-[inset_0_0_0_1px_rgba(163,177,138,0.28)] ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Rupiya"
        width={size}
        height={size}
        className="h-full w-full object-cover select-none"
        draggable={false}
      />
    </span>
  );
}
