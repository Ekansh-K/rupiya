"use client";
import { getUiText } from "@/lib/i18n";
import { useState, useRef } from "react";
import { ChevronRight, ReceiptText, Users } from "lucide-react";
import { useChupkeSe } from "@/lib/store";
import { day, ledger, total, type Row } from "@/lib/ledger";
import { formatINR } from "@/lib/finance";

export function History({
  personal = false,
  full = false,
  period,
}: {
  personal?: boolean;
  full?: boolean;
  period?: string;
}) {
  const { language, transactions, familyEntries, editRecords, profile } =
    useChupkeSe();
  const all = ledger(transactions, familyEntries);
  const today = day();
  const rows = all.filter(
    (t) =>
      (!personal || t.member === "Self") &&
      (!period || t.date.startsWith(period)) &&
      (period === undefined || (t.date && t.date <= today)),
  );
  const [expanded, expand] = useState(full);
  const [query, search] = useState("");
  const [month, setMonth] = useState("");
  const [category, setCategory] = useState("");
  const [member, setMember] = useState("");
  const [date, setDate] = useState("");
  const [attachment, setAttachment] = useState<string>();
  const [processing, setProcessing] = useState(false);
  async function attachImage(file: File) {
    setProcessing(true);
    try {
      const img = await createImageBitmap(file);
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, 1200 / Math.max(img.width, img.height));
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      img.close();
      const data = canvas.toDataURL("image/jpeg", 0.75);
      if (data.length > 600000) throw Error();
      setAttachment(data);
    } catch {
      alert("Choose a smaller receipt photo.");
    } finally {
      setProcessing(false);
    }
  }
  const [current, select] = useState<Row>();
  const dialog = useRef<HTMLDialogElement>(null);
  const filtered = expanded
    ? rows.filter(
        (t) =>
          (!month || t.date.startsWith(month)) &&
          (!date || t.date === date) &&
          (!member || t.member === member) &&
          (!category || t.category === category) &&
          [t.merchant, t.note, t.amountInr, t.source]
            .join(" ")
            .toLowerCase()
            .includes(
              query.trim().toLowerCase().replaceAll(",", "").replace("₹", ""),
            ),
      )
    : rows;
  const options = (list: string[]) =>
    [...new Set(list)].filter(Boolean).map((v) => <option key={v}>{v}</option>);
  const counts = new Map<string, number>();
  const matchKey = (t: Row) => t.date + "/" + t.amountInr;
  for (const t of all)
    counts.set(matchKey(t), (counts.get(matchKey(t)) ?? 0) + 1);
  const duplicates = (t: Row) =>
    all.filter(
      (a) =>
        a.date === t.date &&
        a.amountInr === t.amountInr &&
        (a.family !== t.family || a.id !== t.id),
    );
  function remove(t: Row, keep?: Row) {
    if (
      !confirm(
        keep
          ? "Keep " +
              keep.merchant +
              " and attach any receipt text from " +
              t.merchant +
              "? The other entry will be removed."
          : "Delete this expense? Separate review records will remain.",
      )
    )
      return;
    editRecords((s) => {
      const attach = (item: { receiptText?: string }) =>
        [item.receiptText, t.receiptText].filter(Boolean).join("\n");
      return {
        ...s,
        transactions: s.transactions
          .filter((a) => t.family || a.id !== t.id)
          .map((a) =>
            keep && !keep.family && a.id === keep.id
              ? {
                  ...a,
                  attachment: a.attachment ?? t.attachment,
                  receiptText: attach(a),
                }
              : a,
          ),
        familyEntries: s.familyEntries
          .filter((a) => !t.family || a.id !== t.id)
          .map((a) =>
            keep?.family && a.id === keep.id
              ? {
                  ...a,
                  attachment: a.attachment ?? t.attachment,
                  receiptText: attach(a),
                }
              : a,
          ),
      };
    });
    dialog.current?.close();
  }
  return (
    <section className="ledger">
      <div className="line">
        <h2>{getUiText(language, expanded ? "history" : "recent")}</h2>
        {!full && (
          <button onClick={() => expand(!expanded)}>
            {expanded ? "Close filters" : "Search & filter"}
          </button>
        )}
      </div>
      {expanded && (
        <div className="filters">
          <input
            type="search"
            className="col-span-2"
            placeholder="Search merchant, description or amount"
            aria-label="Search history"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {period === undefined && (
            <select
              aria-label="Month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setDate("");
              }}
            >
              <option value="">All months</option>
              {options(rows.map((t) => t.date.slice(0, 7)))}
            </select>
          )}
          <input
            type="date"
            aria-label="Date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setMonth("");
            }}
          />
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {options(rows.map((t) => t.category))}
          </select>
          {!personal && (
            <select
              aria-label="Member"
              value={member}
              onChange={(e) => setMember(e.target.value)}
            >
              <option value="">All members</option>
              {options(rows.map((t) => t.member))}
            </select>
          )}
          <strong className="col-span-2">
            {filtered.length} entries · {formatINR(total(filtered))}
          </strong>
        </div>
      )}
      <div className="paper">
        {!filtered.length && (
          <p className="py-4">
            {rows.length
              ? "No matching expenses."
              : "Your first expense will appear here."}
          </p>
        )}
        {filtered.map((t, i) => (
          <div key={String(t.family) + t.id}>
            {period === "" &&
              t.date.slice(0, 7) !== filtered[i - 1]?.date.slice(0, 7) && (
                <h3 className="pt-4 font-semibold">
                  {t.date
                    ? new Date(t.date).toLocaleDateString(language, {
                        month: "long",
                        year: "numeric",
                        timeZone: "Asia/Kolkata",
                      })
                    : "Undated"}
                </h3>
              )}
            {expanded && filtered[i - 1]?.date !== t.date && (
              <h3 className="pt-4 font-semibold">{t.date || "Undated"}</h3>
            )}
            <button
              className="purchase"
              onClick={() => {
                setAttachment(t.attachment);
                select(t);
                dialog.current?.showModal();
              }}
            >
              <span className="stamp">
                {t.member === "Self" ? (
                  <ReceiptText size={18} />
                ) : (
                  <Users size={18} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <strong>{t.merchant}</strong>
                <small>
                  {expanded ? t.source : t.category} ·{" "}
                  {t.member === "Self"
                    ? expanded
                      ? t.category
                      : t.date.slice(5).split("-").reverse().join("/")
                    : t.member}
                  {(counts.get(matchKey(t)) ?? 0) > 1 &&
                    " · Possible duplicate"}
                </small>
              </span>
              <strong>{formatINR(t.amountInr)}</strong>
              <ChevronRight size={15} />
            </button>
          </div>
        ))}
      </div>
      <dialog ref={dialog} className="sheet" onClose={() => select(undefined)}>
        {current && (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                merchant = String(f.get("merchant")).trim(),
                category = String(f.get("category")).trim(),
                date = String(f.get("date"));
              if (!merchant || !category) return;
              const patch = {
                attachment,
                category,
                amountInr: Number(f.get("amount")),
                receiptText: String(f.get("receipt")),
                splitWith: f.getAll("split").map(String),
              };
              editRecords((s) =>
                current.family
                  ? {
                      ...s,
                      familyEntries: s.familyEntries.map((a) =>
                        a.id === current.id
                          ? {
                              ...a,
                              ...patch,
                              englishSummary: merchant,
                              cleanedDictation: merchant,
                              translatedSummary: undefined,
                              createdAt:
                                date === current.date
                                  ? a.createdAt
                                  : date + "T12:00:00+05:30",
                            }
                          : a,
                      ),
                    }
                  : {
                      ...s,
                      transactions: s.transactions.map((a) =>
                        a.id === current.id
                          ? { ...a, ...patch, merchant, date }
                          : a,
                      ),
                    },
              );
              dialog.current?.close();
            }}
          >
            <div className="line">
              <h2>Edit expense</h2>
              <button type="button" onClick={() => dialog.current?.close()}>
                {getUiText(language, "close")}
              </button>
            </div>
            <p>
              {current.source} · {current.member}
            </p>
            {current.note && current.note !== current.merchant && (
              <p>{current.note}</p>
            )}
            {current.family &&
              familyEntries
                .filter((e) => e.id === current.id && e.flaggedAsLeak)
                .map((e) => (
                  <p key={e.id}>{e.leakNote || "Check this expense"}</p>
                ))}
            {duplicates(current).map((d) => (
              <button
                type="button"
                className="soft"
                key={d.id}
                onClick={() => remove(d, current)}
              >
                Merge with {d.merchant} · {d.source} · {d.member}
              </button>
            ))}
            <label>
              Description
              <input
                required
                pattern=".*\S.*"
                name="merchant"
                defaultValue={current.merchant}
              />
            </label>
            <label>
              Amount (₹)
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                name="amount"
                defaultValue={current.amountInr}
              />
            </label>
            <label>
              Date
              <input
                required
                type="date"
                max={day()}
                name="date"
                defaultValue={current.date}
              />
            </label>
            <label>
              Category
              <input
                required
                pattern=".*\S.*"
                name="category"
                defaultValue={current.category}
              />
            </label>
            {!!profile.familyMembers?.length && (
              <fieldset>
                Split equally between
                {["Self", ...profile.familyMembers].map((m) => (
                  <label key={m} className="flex gap-2 items-center min-h-12">
                    <input
                      type="checkbox"
                      name="split"
                      value={m}
                      defaultChecked={current.splitWith?.includes(m)}
                    />
                    {m}
                  </label>
                ))}
              </fieldset>
            )}
            <label>
              Receipt text
              <textarea name="receipt" defaultValue={current.receiptText} />
            </label>
            <label>
              Attach receipt photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={processing}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void attachImage(file);
                }}
              />
            </label>
            {attachment?.startsWith("data:image/jpeg;base64,") && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={attachment} alt="Attached receipt" />
                <button type="button" onClick={() => setAttachment(undefined)}>
                  Remove photo
                </button>
              </>
            )}
            <button disabled={processing} className="solid">
              {getUiText(language, "save")}
            </button>
            <button type="button" onClick={() => remove(current)}>
              Delete expense
            </button>
          </form>
        )}
      </dialog>
    </section>
  );
}
