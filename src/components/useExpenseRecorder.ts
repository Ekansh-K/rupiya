"use client";
import { useRef, useEffect, useState } from "react";
import { useChupkeSe } from "@/lib/store";
import type { FamilyEntry, IndianLanguageCode } from "@/types/chupkese";

export function useExpenseRecorder(
  spokenLanguage: IndianLanguageCode,
  memberName: string,
  onDraft: (entry: FamilyEntry) => void,
) {
  const { language } = useChupkeSe();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );
  function cancel() {
    active.current?.abort();
  }

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && recorder.current?.state === "recording") cancel();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  async function toggle() {
    if (recorder.current?.state === "recording") {
      recorder.current.stop();
      return;
    }
    if (active.current) return;
    setError("");
    setBusy(true);
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    let stream: MediaStream | undefined;
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      )
        throw Error("Microphone unavailable.");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted || document.hidden) return;
      const audio = new MediaRecorder(stream);
      recorder.current = audio;
      const parts: Blob[] = [];
      const blob = await new Promise<Blob>((resolve, reject) => {
        audio.ondataavailable = (e) => {
          if (e.data.size) parts.push(e.data);
        };
        audio.onstop = () =>
          resolve(new Blob(parts, { type: audio.mimeType || "audio/webm" }));
        audio.onerror = () => reject(Error("Recording failed. Try again."));
        signal.addEventListener(
          "abort",
          () => {
            if (audio.state === "recording") audio.stop();
          },
          { once: true },
        );
        audio.start();
        setRecording(true);
        setSeconds(0);
        setBusy(false);
        let elapsed = 0;
        const timer = setInterval(() => {
          setSeconds(++elapsed);
          if (elapsed === 45 && audio.state === "recording") audio.stop();
        }, 1000);
        const clear = () => clearInterval(timer);
        audio.addEventListener("stop", clear);
        audio.addEventListener("error", clear);
        signal.addEventListener("abort", clear, { once: true });
      });
      stream.getTracks().forEach((t) => t.stop());
      if (signal.aborted) return;
      setRecording(false);
      setBusy(true);
      if (!blob.size) throw Error("No speech detected. Please try again.");
      const body = new FormData();
      body.append(
        "audio",
        blob,
        "expense." + (blob.type.includes("mp4") ? "m4a" : "webm"),
      );
      body.append("spokenLanguage", spokenLanguage);
      body.append("targetLanguage", language);
      body.append("memberName", memberName);
      body.append("memberRole", memberName === "Self" ? "Self" : "Family");
      const res = await fetch("/api/family/log", {
        method: "POST",
        body,
        signal,
      });
      const result = await res.json();
      if (!res.ok || !result.entry?.rawTranscript)
        throw Error(result.error || "Could not understand the recording.");
      if (!signal.aborted) onDraft(result.entry);
    } catch (e) {
      if (!signal.aborted)
        setError(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Allow microphone access to dictate an expense."
            : e instanceof Error && !(e instanceof TypeError)
              ? e.message
              : "Could not process the recording. Try again.",
        );
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
      if (active.current === controller) {
        active.current = null;
        recorder.current = null;
        setRecording(false);
        setBusy(false);
      }
    }
  }
  return { toggle, cancel, recording, seconds, busy, error };
}
