import { useLayoutEffect, useRef, useState } from "react";

const steps = [
  ["/", "Dashboard", "Review purchases here. Tap a flagged charge to see why it came up, then choose Recover if you want to dispute it."],
  ["/xray", "Expense Scanner", "Upload a bill or paste a payment message. Check the flagged amounts against your receipt."],
  ["/firewall", "Firewall", "Before you buy, say or type what you want and the price. See how much work time it costs, or put it on hold for 48 hours."],
  ["/family", "Family", "Log an expense for yourself or tap Add member to track someone else’s spending. Play the weekly recap here."],
];

export function AppTour({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [target, setTarget] = useState<DOMRect>();
  const [href, title, description] = steps[index];

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { modal.close(); document.body.style.overflow = previous; };
  }, []);

  useLayoutEffect(() => {
    const links = Array.from(document.querySelectorAll<HTMLElement>('[data-tour="' + href + '"]'));
    const measure = () => setTarget(links.find(link => link.offsetWidth)?.getBoundingClientRect());
    const observer = new ResizeObserver(measure);
    links.forEach(link => observer.observe(link));
    window.addEventListener("resize", measure);
    measure();
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [href]);

  const above = target && target.top > window.innerHeight / 2;
  return (
    <dialog ref={dialog} aria-labelledby="tour-title" onCancel={onClose}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent text-[var(--ink-primary)] backdrop:bg-transparent">
      {target && <div className="absolute rounded-full border-2 border-white"
        style={{ left: target.left - 5, top: target.top - 5, width: target.width + 10, height: target.height + 10,
          boxShadow: "0 0 0 200vmax rgb(0 0 0 / 65%)" }} />}
      <section className="absolute w-[min(22rem,calc(100%-2rem))] max-h-[65dvh] overflow-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl"
        style={{ left: target ? "clamp(1rem, " + (target.left + target.width / 2 - 176) + "px, 100% - 23rem)" : "1rem",
          bottom: above ? window.innerHeight - target.top + 20 : undefined, top: above ? undefined : (target?.bottom ?? 16) + 20 }}>
        <div className="flex items-center justify-between text-sm text-[var(--ink-secondary)]">
          <span>{index + 1} of {steps.length}</span>
          <button onClick={onClose} className="py-2">Skip tour</button>
        </div>
        <div aria-live="polite">
          <h2 id="tour-title" className="font-display text-2xl font-semibold">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">{description}</p>
        </div>
        <div className="mt-5 flex items-center justify-between">
          <button disabled={!index} className="py-2 disabled:invisible" onClick={() => setIndex(index - 1)}>Back</button>
          <button className="rounded-xl bg-[var(--btn-primary-bg)] px-5 py-3 text-sm font-semibold text-[var(--btn-primary-ink)]"
            onClick={() => index === steps.length - 1 ? onClose() : setIndex(index + 1)}>
            {index === steps.length - 1 ? "Done" : "Next"}
          </button>
        </div>
      </section>
    </dialog>
  );
}
