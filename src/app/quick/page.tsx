"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { ExpenseReview, spokenDraft } from "@/components/ExpenseReview";
import { Mic, Square } from "lucide-react";
import { useExpenseRecorder } from "@/components/useExpenseRecorder";
import { saveWidgetEntry, useChupkeSe } from "@/lib/store";
import { SUPPORTED_LANGUAGES, type FamilyEntry } from "@/types/chupkese";

export default function QuickExpense() {
  const [draft, setDraft] = useState<FamilyEntry>();
  const [error, setError] = useState(false);
  const { language } = useChupkeSe();
  const recorder = useExpenseRecorder(language, "Self", setDraft);
  const startRecording = useEffectEvent(() => {
    if (!document.hidden) void recorder.toggle();
  });
  useEffect(() => {
    if (!window.RupiyaDevice?.closeWidget) return;
    const params = new URLSearchParams(location.hash.slice(1));
    const language =
      SUPPORTED_LANGUAGES.find((l) =>
        l.code.startsWith(params.get("lang") + "-"),
      )?.code ?? "en-IN";
    const entry = spokenDraft(params.get("expense") ?? "", language);
    const frame = requestAnimationFrame(() => {
      history.replaceState(null, "", location.pathname);
      if (params.has("record")) startRecording();
      else if (params.has("expense")) setDraft(entry);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <main className="p-3">
      {!draft && (
        <section className="editorial-card flex flex-col items-center gap-5 p-5 text-center">
          <h2 className="font-display text-xl font-semibold">Add expense</h2>
          <button
            className="forest-dark-card flex w-full flex-col items-center gap-3 py-8"
            disabled={recorder.busy}
            onClick={recorder.toggle}
          >
            {recorder.recording ? <Square fill="currentColor" /> : <Mic />}
            <span aria-live="polite">
              {recorder.recording
                ? "Stop · " + recorder.seconds + "s"
                : recorder.busy
                  ? "Please wait…"
                  : "Tap to dictate"}
            </span>
          </button>
          {recorder.error && <p role="alert">{recorder.error}</p>}
          <div className="flex w-full gap-3">
            <button className="soft" onClick={() => {
              recorder.cancel();
              window.RupiyaDevice?.closeWidget(false);
            }}>Cancel</button>
            <button className="solid flex-1" onClick={() => {
              recorder.cancel();
              setDraft(spokenDraft("", language));
            }}>Type instead</button>
          </div>
        </section>
      )}
      {draft && (
        <ExpenseReview
          key={draft.id}
          draft={draft}
          onCancel={() => window.RupiyaDevice?.closeWidget(false)}
          onConfirm={(entry) => {
            try {
              saveWidgetEntry(entry);
              window.RupiyaDevice?.closeWidget(true);
            } catch {
              setError(true);
              setDraft({ ...entry, id: crypto.randomUUID() });
            }
          }}
        />
      )}
      {error && (
        <p role="alert">Could not save. Check your storage and try again.</p>
      )}
    </main>
  );
}
