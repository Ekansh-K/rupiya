import React from "react";

interface LiftTextProps {
  children: React.ReactNode;
  className?: string;
}

export function LiftText({ children, className = "" }: LiftTextProps) {
  return (
    <span className={`btn-roll ${className}`}>
      <span>{children}</span>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}
