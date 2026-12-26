"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  FileCheck2,
  Loader2,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DEMO_XRAY_PACKS, type DemoXRayPack } from "@/lib/demo-packs";
import {
  formatINR,
  formatINRCompact,
  LEAK_CATEGORY_META,
} from "@/lib/finance";
import { useChupkeSe } from "@/lib/store";
import type {
  LeakCategory,
  LeakStatus,
  MoneyLeak,
  XRayScanResult,
} from "@/types/chupkese";

type WorkbenchTab = "upload" | "paste";

interface LastRequestPayload {
  mode: "file" | "text";
  file?: File;
  rawText?: string;
  sourceLabel?: string;
  docTypeHint?: XRayScanResult["docType"];
  packId?: string;
}

const SAMPLE_SHORT_LABELS: Record<string, string> = {
  "hdfc-upi-statement": "HDFC Statement",
  "zepto-swiggy-checkout": "Swiggy Bill",
  "hospital-restaurant-bill": "Clinic Bill",
  "upi-sms-alerts": "UPI SMS",
};

function getCategoryPillClasses(category: LeakCategory): string {
  const tone = LEAK_CATEGORY_META[category].tone;
  if (tone === "danger") {
    return "bg-[#FBF0EE] text-[#B33A2A] border-[#EFCBC5]";
  }
  if (tone === "warn") {
    return "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]";
  }
  return "bg-[#E7F0EE] text-[#284B45] border-[#BFD7D2]";
}

function getStatusPillClasses(status: LeakStatus): string | null {
  if (status === "recovered") {
    return "bg-[#EBF2EA] text-[#3A5A40] border-[#C5D7C2]";
  }
  if (status === "disputed") {
    return "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]";
  }
  if (status === "dismissed") {
    return "bg-[#E9E6DD] text-[#68756A] border-[#D8D5CA]";
  }
  return null;
}

export default function XRayPage() {
  const {
    language,
    leaks: storeLeaks,
    lastScanResult,
    addScanResult,
    openRecoveryDrawer,
  } = useChupkeSe();

  const [activeTab, setActiveTab] = useState<WorkbenchTab>("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [rawText, setRawText] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastRequest, setLastRequest] = useState<LastRequestPayload | null>(null);
  const [localResult, setLocalResult] = useState<XRayScanResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultsSectionRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const activeResult = localResult ?? lastScanResult;

  const storeLeakById = useMemo(() => {
    const map = new Map<string, MoneyLeak>();
    for (const item of storeLeaks) {
      map.set(item.id, item);
    }
    return map;
  }, [storeLeaks]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const executeScan = useCallback(
    async (payload: LastRequestPayload) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setLastRequest(payload);
      setScanError(null);
      setIsScanning(true);

      try {
        let response: Response;

        if (payload.mode === "file" && payload.file) {
          const formData = new FormData();
          formData.append("file", payload.file);
          formData.append("language", language);
          formData.append(
            "sourceLabel",
            payload.sourceLabel || payload.file.name
          );
          if (payload.docTypeHint) {
            formData.append("docTypeHint", payload.docTypeHint);
          }

          response = await fetch("/api/xray", {
            method: "POST",
            body: formData,
            signal: controller.signal,
          });
        } else {
          response = await fetch("/api/xray", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              rawText: payload.rawText ?? "",
              sourceLabel: payload.sourceLabel || "Pasted Document",
              language,
              docTypeHint: payload.docTypeHint,
            }),
            signal: controller.signal,
          });
        }

        const data = (await response.json()) as XRayScanResult & {
          error?: string;
        };

        if (!response.ok) {
          throw new Error(
            data.error || `Scan failed (${response.status}). Please retry.`
          );
        }

        setLocalResult(data);
        addScanResult(data);

        window.setTimeout(() => {
          resultsSectionRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 80);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setScanError(
          err instanceof Error ? err.message : "Scan failed. Please try again."
        );
      } finally {
        if (abortControllerRef.current === controller) {
          setIsScanning(false);
        }
      }
    },
    [language, addScanResult]
  );

  const handleRunDemoPack = (pack: DemoXRayPack) => {
    setActiveDemoId(pack.id);
    setActiveTab("paste");
    setRawText(pack.rawText);
    setSourceLabel(pack.sourceLabel);

    void executeScan({
      mode: "text",
      rawText: pack.rawText,
      sourceLabel: pack.sourceLabel,
      docTypeHint: pack.docTypeHint,
      packId: pack.id,
    });
  };

  const handleFileSelect = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setSourceLabel(file.name);
    setActiveDemoId(null);
    setScanError(null);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) {
      handleFileSelect(dropped);
    }
  };

  const handleUploadSubmit = () => {
    if (!selectedFile || isScanning) return;
    void executeScan({
      mode: "file",
      file: selectedFile,
      sourceLabel: selectedFile.name,
    });
  };

  const handlePasteSubmit = () => {
    const trimmed = rawText.trim();
    if (!trimmed || isScanning) return;
    void executeScan({
      mode: "text",
      rawText: trimmed,
      sourceLabel: sourceLabel.trim() || "Pasted Document",
      packId: activeDemoId ?? undefined,
    });
  };

  const handleRetry = () => {
    if (!lastRequest || isScanning) return;
    void executeScan(lastRequest);
  };

  return (
    <AppShell title="X-Ray" rightAction={null}>
      <div className="space-y-5">
        {/* 1. Sample Pills Strip */}
        <section aria-label="Sample documents" className="space-y-2">
          <div className="text-[11px] uppercase tracking-[0.08em] font-semibold text-[#68756A]">
            Try sample
          </div>
          <div className="flex flex-wrap gap-2">
            {DEMO_XRAY_PACKS.map((pack) => {
              const isActive = activeDemoId === pack.id;
              const isRunning = isScanning && isActive;
              return (
                <button
                  key={pack.id}
                  type="button"
                  disabled={isScanning}
                  onClick={() => handleRunDemoPack(pack)}
                  className={`min-h-[38px] px-3.5 rounded-full text-[13px] font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                    isActive
                      ? "bg-[#16221B] text-[#F4F2EC] border-[#16221B]"
                      : "bg-[#FDFCF9] text-[#16221B] border-[#D8D5CA] hover:border-[#344E41]"
                  }`}
                >
                  {isRunning && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                  )}
                  <span>{SAMPLE_SHORT_LABELS[pack.id] ?? pack.title}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Clean Upload / Paste Box */}
        <section className="editorial-card p-4 sm:p-5 space-y-4">
          <div
            role="tablist"
            aria-label="Input mode"
            className="inline-grid grid-cols-2 p-0.5 rounded-[10px] bg-[#E9E6DD] border border-[#D8D5CA]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "upload"}
              onClick={() => setActiveTab("upload")}
              className={`min-h-[36px] px-4 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer ${
                activeTab === "upload"
                  ? "bg-[#FDFCF9] text-[#16221B] shadow-[0_1px_2px_rgba(22,34,27,0.06)]"
                  : "text-[#3F4F45] hover:text-[#16221B]"
              }`}
            >
              Upload
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "paste"}
              onClick={() => setActiveTab("paste")}
              className={`min-h-[36px] px-4 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer ${
                activeTab === "paste"
                  ? "bg-[#FDFCF9] text-[#16221B] shadow-[0_1px_2px_rgba(22,34,27,0.06)]"
                  : "text-[#3F4F45] hover:text-[#16221B]"
              }`}
            >
              Paste
            </button>
          </div>

          {activeTab === "upload" ? (
            <div className="space-y-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label="Upload PDF or bill photo"
                className={`rounded-[12px] border border-dashed px-4 py-6 text-center transition-colors cursor-pointer ${
                  isDragging
                    ? "border-[#344E41] bg-[#EBF2EA]/60"
                    : "border-[#B8C0A8] bg-[#F4F2EC] hover:border-[#344E41]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) =>
                    handleFileSelect(e.target.files?.[0] ?? null)
                  }
                  className="hidden"
                />
                <div className="mx-auto w-9 h-9 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] flex items-center justify-center text-[#344E41]">
                  <Upload className="h-4 w-4" strokeWidth={1.7} />
                </div>
                <p className="mt-2.5 text-[13.5px] font-medium text-[#16221B]">
                  Drop PDF or bill photo
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                {selectedFile ? (
                  <div className="inline-flex items-center gap-2 rounded-[9px] bg-[#E9E6DD] border border-[#D8D5CA] px-3 py-1.5 min-w-0">
                    <FileCheck2
                      className="h-4 w-4 text-[#3A5A40] shrink-0"
                      strokeWidth={1.7}
                    />
                    <span className="text-[13px] font-medium text-[#16221B] truncate">
                      {selectedFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      aria-label="Remove file"
                      className="text-[#68756A] hover:text-[#16221B] cursor-pointer shrink-0"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>
                  </div>
                ) : (
                  <span className="text-[12px] text-[#68756A]">
                    PDF, PNG, JPG, or TXT
                  </span>
                )}

                <button
                  type="button"
                  disabled={!selectedFile || isScanning}
                  onClick={handleUploadSubmit}
                  className="w-full sm:w-auto min-h-[42px] sm:min-h-[38px] px-5 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                >
                  {isScanning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                      <span>Scanning...</span>
                    </>
                  ) : (
                    <>
                      <ScanLine className="h-4 w-4" strokeWidth={1.7} />
                      <span>Scan</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  if (activeDemoId) setActiveDemoId(null);
                }}
                rows={5}
                placeholder="Paste bank statement lines, bill breakdown, or UPI SMS..."
                className="w-full rounded-[10px] bg-[#F4F2EC] border border-[#D8D5CA] focus:border-[#344E41] focus:bg-[#FDFCF9] p-3 text-[13px] leading-relaxed text-[#16221B] placeholder:text-[#68756A] focus:outline-none resize-y"
              />

              <div className="flex items-center justify-between gap-2.5">
                {rawText ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRawText("");
                      setSourceLabel("");
                      setActiveDemoId(null);
                    }}
                    className="text-[12.5px] text-[#68756A] hover:text-[#16221B] cursor-pointer"
                  >
                    Clear
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  disabled={!rawText.trim() || isScanning}
                  onClick={handlePasteSubmit}
                  className="min-h-[42px] sm:min-h-[38px] px-5 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isScanning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                      <span>Scanning...</span>
                    </>
                  ) : (
                    <>
                      <ScanLine className="h-4 w-4" strokeWidth={1.7} />
                      <span>Scan</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Compact Loading Strip */}
          {isScanning && (
            <div
              aria-live="polite"
              className="rounded-[10px] bg-[#E7F0EE] border border-[#BFD7D2] px-3.5 py-2.5 flex items-center gap-2.5 text-[13px] font-medium text-[#284B45]"
            >
              <Loader2 className="h-4 w-4 animate-spin shrink-0" strokeWidth={2} />
              <span>Scanning...</span>
            </div>
          )}
        </section>

        {/* Error Banner */}
        {scanError && !isScanning && (
          <div
            role="alert"
            className="rounded-[12px] bg-[#FBF0EE] border border-[#EFCBC5] px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-[13px] text-[#B33A2A] min-w-0">
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span className="truncate">{scanError}</span>
            </div>
            {lastRequest && (
              <button
                type="button"
                onClick={handleRetry}
                className="min-h-[34px] px-3 rounded-[8px] bg-[#FDFCF9] border border-[#EFCBC5] hover:border-[#B33A2A] text-[#B33A2A] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {/* 3. Results */}
        {activeResult && (
          <div ref={resultsSectionRef} className="space-y-5 scroll-mt-20">
            {/* Compact 3-Number Strip */}
            <section className="editorial-card overflow-hidden">
              <div className="grid grid-cols-3 divide-x divide-[#D8D5CA]">
                <div className="p-3.5 sm:p-5 min-w-0">
                  <div className="text-[11px] font-medium text-[#68756A] truncate">
                    Monthly Leak
                  </div>
                  <div
                    className={`mt-1.5 font-display tabular-nums text-[20px] sm:text-[28px] font-semibold tracking-[-0.02em] leading-none truncate ${
                      activeResult.totalMonthlyLeakInr > 0
                        ? "text-[#B33A2A]"
                        : "text-[#3A5A40]"
                    }`}
                  >
                    {formatINR(activeResult.totalMonthlyLeakInr)}
                  </div>
                </div>

                <div className="p-3.5 sm:p-5 min-w-0">
                  <div className="text-[11px] font-medium text-[#68756A] truncate">
                    One-Time
                  </div>
                  <div className="mt-1.5 tabular-nums text-[18px] sm:text-[24px] font-semibold tracking-[-0.02em] leading-none text-[#16221B] truncate">
                    {formatINR(activeResult.totalOneTimeRecoverableInr)}
                  </div>
                </div>

                <div className="p-3.5 sm:p-5 min-w-0">
                  <div className="text-[11px] font-medium text-[#68756A] truncate">
                    10-Yr SIP
                  </div>
                  <div className="mt-1.5 tabular-nums text-[18px] sm:text-[24px] font-semibold tracking-[-0.02em] leading-none text-[#9E5D14] truncate">
                    {formatINRCompact(activeResult.tenYearSipLostInr)}
                  </div>
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2 border-t border-[#D8D5CA] bg-[#F4F2EC] flex items-center justify-between gap-2 text-[11.5px] text-[#68756A]">
                <span className="truncate">{activeResult.sourceLabel}</span>
                {activeResult.prismLatencyMs > 0 && (
                  <span className="tabular-nums shrink-0 text-[#284B45]">
                    Prism · {activeResult.prismLatencyMs}ms
                  </span>
                )}
              </div>
            </section>

            {/* Convenience Tax Card */}
            {activeResult.convenienceTax &&
              (() => {
                const ct = activeResult.convenienceTax;
                const finalBill = ct.itemSubtotalInr + ct.hiddenFeesInr;
                const itemPct =
                  finalBill > 0
                    ? Math.round((ct.itemSubtotalInr / finalBill) * 100)
                    : 0;
                const feePct = Math.max(0, 100 - itemPct);

                return (
                  <section className="editorial-card overflow-hidden">
                    <div className="px-4 sm:px-5 py-3.5 bg-[#16221B] text-[#F4F2EC] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[13.5px] tabular-nums">
                        <span className="text-[#DAD7CD]">
                          Food {formatINR(ct.itemSubtotalInr)}
                        </span>
                        <span className="text-[#588157]">·</span>
                        <span className="text-[#F4A69A]">
                          Fees {formatINR(ct.hiddenFeesInr)}
                        </span>
                      </div>
                      <span className="text-[14px] font-semibold tabular-nums text-[#F4A69A]">
                        {ct.convenienceTaxPercent.toFixed(1)}% extra
                      </span>
                    </div>

                    <div className="p-4 sm:p-5 space-y-3.5">
                      <div className="h-2.5 w-full rounded-full bg-[#E9E6DD] overflow-hidden flex">
                        <div
                          className="h-full bg-[#3A5A40]"
                          style={{ width: `${itemPct}%` }}
                        />
                        <div
                          className="h-full bg-[#B33A2A]"
                          style={{ width: `${feePct}%` }}
                        />
                      </div>

                      {ct.feeItems.length > 0 && (
                        <ul className="divide-y divide-[#D8D5CA]">
                          {ct.feeItems.map((fee, idx) => (
                            <li
                              key={`${fee.label}-${idx}`}
                              className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-[13px]"
                            >
                              <span className="text-[#16221B] truncate">
                                {fee.label}
                              </span>
                              <span className="tabular-nums font-semibold text-[#B33A2A] shrink-0">
                                {formatINR(fee.amountInr)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </section>
                );
              })()}

            {/* Leaks List */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] uppercase tracking-[0.08em] font-semibold text-[#68756A]">
                  Leaks
                </h2>
                <span className="text-[12px] tabular-nums text-[#68756A]">
                  {activeResult.leaks.length}
                </span>
              </div>

              {activeResult.leaks.length === 0 ? (
                <div className="editorial-card p-6 text-center flex flex-col items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#3A5A40]" strokeWidth={1.7} />
                  <p className="text-[13.5px] font-medium text-[#16221B]">
                    No leaks found
                  </p>
                </div>
              ) : (
                <ul className="editorial-card divide-y divide-[#D8D5CA]">
                  {activeResult.leaks.map((scannedLeak) => {
                    const liveLeak =
                      storeLeakById.get(scannedLeak.id) ?? scannedLeak;
                    const categoryMeta = LEAK_CATEGORY_META[liveLeak.category];
                    const statusClass = getStatusPillClasses(liveLeak.status);
                    const confidencePct = Math.round(
                      liveLeak.prism.isLeakProb * 100
                    );
                    const isRecovered = liveLeak.status === "recovered";

                    return (
                      <li
                        key={liveLeak.id}
                        className="px-4 sm:px-5 py-3.5 space-y-1.5"
                      >
                        {/* Line 1: Merchant + Category Pill + Amount */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[14px] font-semibold text-[#16221B] truncate">
                              {liveLeak.merchant}
                            </span>
                            <span
                              className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-[6px] border ${getCategoryPillClasses(
                                liveLeak.category
                              )}`}
                            >
                              {categoryMeta.shortLabel}
                            </span>
                            {statusClass && (
                              <span
                                className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-[6px] border capitalize ${statusClass}`}
                              >
                                {liveLeak.status}
                              </span>
                            )}
                          </div>
                          <span
                            className={`tabular-nums text-[14.5px] font-semibold shrink-0 ${
                              isRecovered ? "text-[#3A5A40]" : "text-[#B33A2A]"
                            }`}
                          >
                            {formatINR(liveLeak.amountInr)}
                            {liveLeak.isRecurringMonthly ? "/mo" : ""}
                          </span>
                        </div>

                        {/* Line 2: 1-line summary + Confidence + Recover -> */}
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-[12.5px] text-[#3F4F45] truncate min-w-0">
                            {liveLeak.summary}
                          </p>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="text-[11.5px] tabular-nums font-medium text-[#284B45]">
                              {confidencePct}%
                            </span>
                            <button
                              type="button"
                              onClick={() => openRecoveryDrawer(liveLeak)}
                              className="min-h-[32px] px-3 rounded-[8px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <span>Recover</span>
                              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Returns */}
            {activeResult.warranties.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-[13px] uppercase tracking-[0.08em] font-semibold text-[#68756A]">
                  Returns
                </h2>
                <ul className="editorial-card divide-y divide-[#D8D5CA]">
                  {activeResult.warranties.map((item) => (
                    <li
                      key={item.id}
                      className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
                    >
                      <span className="text-[13.5px] font-medium text-[#16221B] truncate">
                        {item.productName}
                      </span>
                      <span
                        className={`text-[12px] tabular-nums font-medium px-2 py-0.5 rounded-[6px] border shrink-0 ${
                          item.daysLeftReturn > 0
                            ? "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]"
                            : "bg-[#EBF2EA] text-[#3A5A40] border-[#C5D7C2]"
                        }`}
                      >
                        {item.daysLeftReturn > 0
                          ? `${item.daysLeftReturn}d left`
                          : item.warrantyUntil}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
