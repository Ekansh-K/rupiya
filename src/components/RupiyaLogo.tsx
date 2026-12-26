import React from "react";

interface RupiyaLogoProps {
  variant?: "crest" | "jade";
  size?: number;
  className?: string;
}

/**
 * Frameless transparent Sculpted Jade Ribbon ₹ emblem (no outer box or border).
 */
export function RupiyaLogo({
  size = 34,
  className = "",
}: RupiyaLogoProps) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/rupiya-mark.png"
      alt="Rupiya"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain select-none drop-shadow-[0_1px_2px_rgba(17,26,21,0.18)] ${className}`}
      draggable={false}
    />
  );
}
