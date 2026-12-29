import { useRef } from "react";
import type { FamilyEntry, IndianLanguageCode } from "@/types/chupkese";
import { useChupkeSe } from "@/lib/store";

export function spokenDraft(
  text: string,
  language: IndianLanguageCode,
): FamilyEntry {
  const amounts = text
    .replace(/(\d),(?=\d{2,3}\b)/g, "$1")
    .match(/\d+(?:\.\d+)?/g);
  return {
    id: crypto.randomUUID(),
    rawTranscript: text,
    englishSummary: text,
    cleanedDictation: text,
    spokenLanguage: language,
    category: "Other",
    amountInr: amounts?.length === 1 ? Number(amounts[0]) : 0,
    memberName: "Self",
    memberRole: "Self",
    flaggedAsLeak: false,
    prismRiskProb: 0,
    createdAt: new Date().toISOString(),
  };
}

export function ExpenseReview({
  draft,
  onConfirm,
  onCancel,
}: {
  draft: FamilyEntry;
  onConfirm: (entry: FamilyEntry) => void;
  onCancel: () => void;
}) {
  const { profile } = useChupkeSe();
  const submitted = useRef(false);
  const members = profile.familyMembers ?? [];
  const normalize = (s: string) =>
    " " +
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
      .trim() +
    " ";
  const note = normalize(draft.rawTranscript);
  const matches = members.filter((name) => note.includes(normalize(name)));
  const member =
    matches.length === 1
      ? matches[0]
      : matches.length > 1
        ? ""
        : members.includes(draft.memberName)
          ? draft.memberName
          : "Self";
  const category =
    draft.category === "Other"
      ? ([
          ["Groceries & Kirana", /grocer|vegetable|milk|kirana/],
          [
            "Dining & Delivery",
            /lunch|dinner|breakfast|coffee|restaurant|swiggy|zomato/,
          ],
          ["Transport & FASTag", /uber|metro|taxi|fuel|petrol|bus /],
          ["Pharmacy & Health", /medicine|pharmacy|doctor/],
        ] as const)
      : null;
  const suggested =
    category?.find(([, pattern]) => pattern.test(note))?.[0] || draft.category;
  return (
    <form
      className="expense-review editorial-card p-4 grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (submitted.current) return;
        const f = new FormData(e.currentTarget),
          memberName = String(f.get("member")),
          amountInr = Number(f.get("amount")),
          description = String(f.get("description")).trim(),
          category = String(f.get("category")).trim();
        if (
          !description ||
          !category ||
          !memberName ||
          !Number.isFinite(amountInr) ||
          amountInr <= 0
        )
          return;
        submitted.current = true;
        onConfirm({
          ...draft,
          memberName,
          memberRole: memberName === "Self" ? "Self" : "Family",
          amountInr,
          category,
          englishSummary: description,
          translatedSummary: undefined,
          cleanedDictation: description,
          createdAt: new Date().toISOString(),
        });
      }}
    >
      <h2 className="font-display text-xl font-semibold">Review expense</h2>
      <label>
        Description
        <textarea
          name="description"
          maxLength={1200}
          required
          rows={2}
          defaultValue={draft.rawTranscript}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label>
          Amount (₹)
          <input
            name="amount"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            required
            defaultValue={draft.amountInr > 0 ? draft.amountInr : ""}
          />
        </label>
        <label>
          For
          <select name="member" required defaultValue={member}>
            <option value="">Choose member</option>
            <option value="Self">Myself</option>
            {members.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Category
        <input
          name="category"
          required
          pattern=".*\S.*"
          maxLength={80}
          defaultValue={suggested}
        />
      </label>
      {draft.flaggedAsLeak && draft.leakNote && (
        <p className="text-sm">{draft.leakNote}</p>
      )}
      <div className="flex gap-3">
        <button type="button" className="soft" onClick={onCancel}>
          Cancel
        </button>
        <button className="solid flex-1">Save expense</button>
      </div>
    </form>
  );
}
