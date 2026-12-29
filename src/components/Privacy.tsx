import { useState } from "react";
import { useChupkeSe, type PersistedState } from "@/lib/store";
import { LEAK_CATEGORY_META } from "@/lib/finance";
import { ledger } from "@/lib/ledger";
import { SUPPORTED_LANGUAGES } from "@/types/chupkese";

declare global {
  interface Window {
    RupiyaDevice?: {
      save: (data: string, csv: boolean) => void;
      setPrivacy: (lock: boolean, secure: boolean) => boolean;
      closeWidget: (saved:boolean)=>void;
      pinWidget: ()=>void;
      locked: () => boolean;
      secure: () => boolean;
    };
  }
}

function download(data: string, csv = false) {
  if (window.RupiyaDevice) return window.RupiyaDevice.save(data, csv);
  const a = document.createElement("a");
  a.download = csv ? "expenses.csv" : "rupiya.json";
  a.href = URL.createObjectURL(
    new Blob([data], { type: csv ? "text/csv" : "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function valid(s: PersistedState) {
  const texts = (o: object, keys: string[]) =>
    keys.every((k) => typeof Reflect.get(o, k) === "string");
  return (
    s &&
    SUPPORTED_LANGUAGES.some((l) => l.code === s.language) &&
    s.profile &&
    typeof s.profile.monthlyIncomeInr === "number" &&
    [
      s.transactions,
      s.familyEntries,
      s.cooldowns,
      s.leaks,
      s.warranties,
      s.convenienceTaxes,
      s.firewallHistory,
    ].every(Array.isArray) &&
    (!s.profile.familyMembers ||
      (Array.isArray(s.profile.familyMembers) &&
        s.profile.familyMembers.every((n) => typeof n === "string"))) &&
    s.leaks.every(
      (l) =>
        texts(l, ["id", "title", "merchant", "summary", "evidenceSnippet"]) &&
        Object.hasOwn(LEAK_CATEGORY_META, l.category) &&
        Number.isFinite(l.amountInr),
    ) &&
    s.cooldowns.every((c) => texts(c, ["id", "itemName", "unlocksAt"])) &&
    s.warranties.every((w) =>
      texts(w, ["id", "productName", "returnDeadline"]),
    ) &&
    s.firewallHistory.every(
      (h) =>
        h.prism &&
        texts(h, [
          "id",
          "itemName",
          "personaResponseNative",
          "personaResponseEnglish",
        ]) &&
        Number.isFinite(h.workHoursCost),
    ) &&
    (!s.lastScanResult ||
      (Array.isArray(s.lastScanResult.leaks) &&
        Array.isArray(s.lastScanResult.warranties) &&
        Array.isArray(s.lastScanResult.productsUsed))) &&
    [...s.transactions, ...s.familyEntries].every(
      (t) =>
        (!t.attachment || typeof t.attachment === "string") &&
        (!t.splitWith ||
          (Array.isArray(t.splitWith) &&
            t.splitWith.every((m) => typeof m === "string"))),
    ) &&
    s.transactions.every(
      (t) =>
        texts(t, ["merchant", "date", "category", "id"]) &&
        Number.isFinite(t.amountInr),
    ) &&
    s.familyEntries.every(
      (t) =>
        texts(t, ["memberName", "createdAt", "id", "englishSummary"]) &&
        Number.isFinite(t.amountInr),
    )
  );
}
export function Privacy({ close }: { close: () => void }) {
  const {
    profile,
    updateProfile,
    backup,
    restore,
    transactions,
    familyEntries,
  } = useChupkeSe();
  const [error, setError] = useState("");
  const device =
    typeof window !== "undefined" ? window.RupiyaDevice : undefined;
  const [lock, setLock] = useState(() => device?.locked() ?? false);
  const [secure, setSecure] = useState(() => device?.secure() ?? false);
  function change(l: boolean, s: boolean) {
    if (device?.setPrivacy(l, s)) {
      setLock(l);
      setSecure(s);
      setError("");
    } else setError("Set a screen lock on your phone first.");
  }
  return (
    <details className="text-sm space-y-3">
      <summary className="font-semibold py-3">Privacy & data</summary>
      <p>
        Records stay on this device. Scans, expense descriptions, voice input
        and purchase questions go to Rupiya and its AI providers for processing.
        Backups include plain-text records and attached photos. They exclude
        voice playback audio.
      </p>
      {device && (
        <>
          <label className="block">
            <input
              type="checkbox"
              checked={lock}
              onChange={() => change(!lock, secure)}
            />{" "}
            Require device lock
          </label>
          <label className="block">
            <input
              type="checkbox"
              checked={secure}
              onChange={() => change(lock, !secure)}
            />{" "}
            Block screenshots and recent app previews
          </label>
        </>
      )}
      <label className="block">
        <input
          type="checkbox"
          checked={profile.autoplay !== false}
          onChange={(e) => updateProfile({ autoplay: e.target.checked })}
        />{" "}
        Play Firewall replies automatically
      </label>
      <div className="grid gap-2">
        <button
          className="soft"
          onClick={() => {
            const csv = ledger(transactions, familyEntries).map((t) =>
              [t.date, t.merchant, t.category, t.member, t.amountInr, t.source]
                .map(
                  (v) =>
                    '"' +
                    String(v)
                      .replace(/^([\s]*[=+@-])/, "'$1")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(","),
            );
            download(
              ["Date,Description,Category,Member,INR,Source", ...csv].join(
                "\r\n",
              ),
              true,
            );
          }}
        >
          Export expenses as CSV
        </button>
        <button className="soft" onClick={() => download(backup())}>
          Save backup
        </button>
        <label>
          Restore backup
          <input
            className="block max-w-full py-2"
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                if (f.size > 4500000) throw Error();
                const raw = await f.text();
                if (!valid(JSON.parse(raw))) throw Error();
                if (confirm("Replace all current records with this backup?")) {
                  restore(raw);
                  close();
                }
              } catch {
                setError("Choose a valid Rupiya backup under 4.5 MB.");
              }
            }}
          />
        </label>
        <button
          className="text-[var(--danger)] min-h-12"
          onClick={() => {
            if (
              confirm("Permanently delete this profile and its local records?")
            ) {
              restore(null);
              close();
            }
          }}
        >
          Delete local records
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
