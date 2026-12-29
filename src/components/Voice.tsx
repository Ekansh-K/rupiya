import { getUiText } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { getPersonaConfig } from "@/lib/finance";
import type { FirewallPersonaId, IndianLanguageCode } from "@/types/chupkese";

const faces = {
  indian_papa: ["#eed1a7", "M14 30q3-6 10-3 7-3 10 3-7 2-10-1-3 3-10 1"],
  ruthless_ca: ["#b3c8db", "M11 20h11v6H11zM26 20h11v6H26zM22 22h4"],
  elder_sister: ["#e9b9af", "M24 14v3M10 28v6M38 28v6"],
  best_friend: ["#cfc0e7", "M11 17Q20 5 37 16L15 14"],
  coach: ["#bbd8af", "M10 17h28v-4H10z"],
};
let playing: HTMLAudioElement | undefined;
export function Voice({
  persona,
  language,
}: {
  persona: FirewallPersonaId;
  language: IndianLanguageCode;
}) {
  const [status, setStatus] = useState("Preview");
  const ref = useRef<HTMLAudioElement>(null);
  const voice = getPersonaConfig(persona);
  useEffect(() => {
    const a = ref.current;
    return () => a?.pause();
  }, [persona]);
  return (
    <button
      type="button"
      className="flex flex-col items-center text-xs shrink-0"
      aria-label={"Preview " + voice.name}
      disabled={status === "Loading"}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const a = ref.current!;
        if (!a.paused) {
          a.pause();
          return;
        }
        playing?.pause();
        playing = a;
        setStatus("Loading");
        try {
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: "Before you buy, let's check the price against your savings goal.",
              speaker: voice.speaker,
              languageCode: language,
            }),
          });
          const data = await res.json();
          if (!data.audioDataUrl) throw Error();
          if (playing !== a || !a.isConnected) {
            setStatus("Preview");
            return;
          }
          a.src = data.audioDataUrl;
          await a.play();
          setStatus("Stop");
        } catch {
          setStatus("Retry");
        }
      }}
    >
      <svg width="44" height="44" viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="24" fill={faces[persona][0]} />
        <path fill="#34312e" d="M7 46q17-21 34 0M9 24Q5 4 24 4t15 20" />
        <rect x="11" y="9" width="26" height="29" rx="13" fill="#cd8d60" />
        <path fill="#34312e" d="M10 20Q8 2 27 6q10 0 12 13l-12-7z" />
        <g stroke="#342923" strokeWidth="2" strokeLinecap="round" fill="none">
          <path d="M17 22h1m12 0h1M21 31q3 2 6 0" />
          <path d={faces[persona][1]} />
        </g>
      </svg>
      {status === "Preview" ? getUiText(language, "preview") : status}
      <audio
        ref={ref}
        onPause={() => setStatus("Preview")}
        onEnded={() => setStatus("Preview")}
      />
    </button>
  );
}
