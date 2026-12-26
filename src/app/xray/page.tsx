"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Cpu,
  FileCheck2,
  FileText,
  Landmark,
  Loader2,
  Receipt,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DEMO_XRAY_PACKS, type DemoXRayPack } from "@/lib/demo-packs";
import { formatINR, LEAK_CATEGORY_META } from "@/lib/finance";
import { useChupkeSe } from "@/lib/store";
import type {
  LeakCategory,
  LeakStatus,
  MoneyLeak,
  PrismLeakScores,
  XRayScanResult,
} from "@/types/chupkese";

type WorkbenchTab = "upload" | "paste";

type DocTypeHintValue = "auto" | XRayScanResult["docType"];

interface LastRequestPayload {
  mode: "file" | "text";
  file?: File;
  rawText?: string;
  sourceLabel?: string;
  docTypeHint?: XRayScanResult["docType"];
  packId?: string;
}

const DOC_TYPE_OPTIONS: Array<{ value: DocTypeHintValue; label: string }> = [
  { value: "auto", label: "Auto-detect document" },
  { value: "bank_statement", label: "Bank / UPI Statement" },
  { value: "quick_commerce", label: "Quick-Commerce / Food Bill" },
  { value: "hospital_bill", label: "Hospital / Clinic Bill" },
  { value: "restaurant_bill", label: "Restaurant Bill" },
  { value: "sms_alerts", label: "Bank & UPI SMS Alerts" },
  { value: "handwritten_receipt", label: "Handwritten Receipt" },
];

const DOC_TYPE_LABELS: Record<XRayScanResult["docType"], string> = {
  bank_statement: "Bank Statement",
  quick_commerce: "Quick-Commerce Checkout",
  hospital_bill: "Hospital / Clinic Bill",
  restaurant_bill: "Restaurant Bill",
  sms_alerts: "UPI & Bank SMS",
  handwritten_receipt: "Handwritten Receipt",
};

const PIPELINE_STAGES = [
  {
    id: "parse",
    label: "Document AI / Parser",
    detail: "Extracting structured line items & merchant narrations",
  },
  {
    id: "extract",
    label: "Sarvam 105B Extraction",
    detail: "Auditing AutoPay traps, dark patterns & Indian billing rules",
  },
  {
    id: "prism",
    label: "Sarvam Prism Calibrated Scoring",
    detail: "Computing calibrated leak, trap & recoverability probabilities",
  },
  {
    id: "mayura",
    label: "Mayura Language Sync",
    detail: "Localizing audit findings to your selected Indian language",
  },
] as const;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getCategoryPillClasses(category: LeakCategory): string {
  const tone = LEAK_CATEGORY_META[category].tone;
  if (tone === "danger") {
    return "bg-[#FDF2F0] text-[#C43B2B] border-[#F5D0CA]";
  }
  if (tone === "warn") {
    return "bg-[#FEF7EC] text-[#B5670E] border-[#F5DEC0]";
  }
  return "bg-[#F0F2FB] text-[#2E3A8C] border-[#D4DBF5]";
}

function getSeverityBadge(severity: PrismLeakScores["severityLabel"]): {
  label: string;
  className: string;
} {
  switch (severity) {
    case "critical":
      return {
        label: "Critical",
        className: "bg-[#FDF2F0] text-[#C43B2B] border-[#F5D0CA]",
      };
    case "high":
      return {
        label: "High",
        className: "bg-[#FEF7EC] text-[#B5670E] border-[#F5DEC0]",
      };
    case "medium":
      return {
        label: "Medium",
        className: "bg-[#F3F1EC] text-[#56534D] border-[#E6E3DC]",
      };
    default:
      return {
        label: "Low",
        className: "bg-[#EEF8F4] text-[#0E7A5F] border-[#C4E7DB]",
      };
  }
}

function getStatusBadge(status: LeakStatus): {
  label: string;
  className: string;
} | null {
  if (status === "recovered") {
    return {
      label: "Recovered",
      className: "bg-[#EEF8F4] text-[#0E7A5F] border-[#C4E7DB]",
    };
  }
  if (status === "disputed") {
    return {
      label: "Disputed",
      className: "bg-[#FEF7EC] text-[#B5670E] border-[#F5DEC0]",
    };
  }
  if (status === "dismissed") {
    return {
      label: "Dismissed",
      className: "bg-[#F3F1EC] text-[#8A867D] border-[#E6E3DC]",
    };
  }
  return null;
}

function PrismProbabilityBar({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2 text-[11px] leading-none mb-1.5">
        <span className="text-[#56534D] truncate">{label}</span>
        <span className="font-mono tabular-nums font-medium text-[#2E3A8C] shrink-0">
          {pct}%
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#F0F2FB] border border-[#D4DBF5]/70 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#2E3A8C] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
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
  const [docTypeHint, setDocTypeHint] = useState<DocTypeHintValue>("auto");
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [pipelineStage, setPipelineStage] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastRequest, setLastRequest] = useState<LastRequestPayload | null>(null);

  const [localResult, setLocalResult] = useState<XRayScanResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultsSectionRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Use newly scanned result if present, otherwise fall back to persisted lastScanResult
  const activeResult = localResult ?? lastScanResult;

  // Map latest leak status from store onto activeResult leaks so drawer actions reflect immediately
  const storeLeakById = useMemo(() => {
    const map = new Map<string, MoneyLeak>();
    for (const item of storeLeaks) {
      map.set(item.id, item);
    }
    return map;
  }, [storeLeaks]);

  // Advance pipeline step indicator and elapsed counter while scanning
  useEffect(() => {
    if (!isScanning) return;

    const startTime = Date.now();
    const timerInterval = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      setElapsedMs(elapsed);
      if (elapsed < 1200) {
        setPipelineStage(0);
      } else if (elapsed < 3400) {
        setPipelineStage(1);
      } else if (elapsed < 6000) {
        setPipelineStage(2);
      } else {
        setPipelineStage(3);
      }
    }, 120);

    return () => {
      window.clearInterval(timerInterval);
    };
  }, [isScanning]);

  // Cleanup in-flight request on unmount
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
      setPipelineStage(0);
      setElapsedMs(0);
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
              sourceLabel: payload.sourceLabel || "Pasted Financial Statement",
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
            data.error ||
              `X-Ray audit failed with status ${response.status}. Please retry.`
          );
        }

        setPipelineStage(3);
        setLocalResult(data);
        addScanResult(data);

        // Gently scroll results into view on mobile or long viewports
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
        const message =
          err instanceof Error
            ? err.message
            : "Could not complete X-Ray scan. Please try again.";
        setScanError(message);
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
    setDocTypeHint(pack.docTypeHint);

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
      docTypeHint: docTypeHint === "auto" ? undefined : docTypeHint,
    });
  };

  const handlePasteSubmit = () => {
    const trimmed = rawText.trim();
    if (!trimmed || isScanning) return;
    void executeScan({
      mode: "text",
      rawText: trimmed,
      sourceLabel: sourceLabel.trim() || "Pasted Financial Document",
      docTypeHint: docTypeHint === "auto" ? undefined : docTypeHint,
      packId: activeDemoId ?? undefined,
    });
  };

  const handleRetry = () => {
    if (!lastRequest || isScanning) return;
    void executeScan(lastRequest);
  };

  return (
    <AppShell
      title="Leak X-Ray"
      subtitle="Audit PDF statements, checkout bills, handwritten receipts, and UPI SMS"
      rightAction={
        <Link
          href="/"
          className="h-9 px-3 rounded-[8px] bg-white border border-[#E6E3DC] hover:border-[#D3CFC5] text-[13px] font-medium text-[#141413] inline-flex items-center gap-1.5 transition-colors"
        >
          <span>Overview</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-[#56534D]" strokeWidth={1.5} />
        </Link>
      }
    >
      <div className="space-y-6">
        {/* 1. One-Click Indian Demo Packs Section */}
        <section aria-labelledby="demo-packs-heading" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
                One-Click Indian Audit Packs
              </div>
              <h2
                id="demo-packs-heading"
                className="text-[16px] font-semibold tracking-[-0.02em] text-[#141413] mt-0.5"
              >
                Test live Sarvam X-Ray on real Indian billing traps
              </h2>
            </div>
            <p className="text-[12px] text-[#8A867D]">
              Loads document text &amp; triggers live{" "}
              <span className="text-[#56534D] font-medium">105B + Prism</span>{" "}
              audit in one click
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DEMO_XRAY_PACKS.map((pack) => {
              const isActivePack = activeDemoId === pack.id;
              const isThisScanning = isScanning && isActivePack;
              return (
                <div
                  key={pack.id}
                  className={`bg-white rounded-[12px] border p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                    isActivePack
                      ? "border-[#141413] shadow-[0_1px_3px_rgba(20,20,19,0.06)]"
                      : "border-[#E6E3DC] hover:border-[#D3CFC5]"
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <h3 className="text-[14px] font-semibold tracking-[-0.015em] text-[#141413] leading-snug">
                          {pack.title}
                        </h3>
                        <p className="text-[12px] text-[#56534D] mt-1 leading-relaxed">
                          {pack.subtitle}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-[6px] border whitespace-nowrap ${
                          pack.id === "zepto-swiggy-checkout"
                            ? "bg-[#FDF2F0] text-[#C43B2B] border-[#F5D0CA]"
                            : pack.id === "hospital-restaurant-bill"
                              ? "bg-[#FEF7EC] text-[#B5670E] border-[#F5DEC0]"
                              : pack.id === "upi-sms-alerts"
                                ? "bg-[#F0F2FB] text-[#2E3A8C] border-[#D4DBF5]"
                                : "bg-[#F3F1EC] text-[#141413] border-[#E6E3DC]"
                        }`}
                      >
                        {pack.badge}
                      </span>
                    </div>

                    {/* Concise highlight tags */}
                    <div className="flex flex-wrap gap-1.5">
                      {pack.previewHighlights.slice(0, 3).map((highlight) => (
                        <span
                          key={highlight}
                          className="inline-flex items-center max-w-full rounded-[6px] bg-[#FAF9F6] border border-[#E6E3DC] px-2 py-0.5 text-[11px] text-[#56534D] truncate"
                        >
                          {highlight}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#E6E3DC] flex items-center justify-between gap-3">
                    <span className="text-[11px] font-mono text-[#8A867D] truncate">
                      {pack.sourceLabel}
                    </span>
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => handleRunDemoPack(pack)}
                      className={`shrink-0 h-8 px-3 rounded-[7px] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                        isActivePack
                          ? "bg-[#141413] text-[#FAF9F6] hover:bg-[#2A2927]"
                          : "bg-[#FAF9F6] border border-[#E6E3DC] hover:border-[#141413] text-[#141413]"
                      }`}
                    >
                      {isThisScanning ? (
                        <>
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            strokeWidth={1.5}
                          />
                          <span>Auditing...</span>
                        </>
                      ) : (
                        <>
                          <ScanLine className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Run Live X-Ray</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. Unified Input Workbench */}
        <section
          aria-labelledby="workbench-heading"
          className="bg-white rounded-[12px] border border-[#E6E3DC] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2
                id="workbench-heading"
                className="text-[15px] font-semibold tracking-[-0.015em] text-[#141413]"
              >
                Document &amp; SMS Audit Workbench
              </h2>
              <p className="text-[12px] text-[#8A867D] mt-0.5">
                Upload PDFs, checkout screenshots, handwritten clinic bills, or
                paste bank/UPI alerts
              </p>
            </div>

            {/* Segmented Mode Toggle */}
            <div
              role="tablist"
              aria-label="Input mode"
              className="inline-grid grid-cols-2 p-1 rounded-[9px] bg-[#F3F1EC] border border-[#E6E3DC] self-start sm:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "upload"}
                onClick={() => setActiveTab("upload")}
                className={`px-3 py-1.5 rounded-[7px] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === "upload"
                    ? "bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.05)]"
                    : "text-[#56534D] hover:text-[#141413]"
                }`}
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Upload PDF / Photo</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "paste"}
                onClick={() => setActiveTab("paste")}
                className={`px-3 py-1.5 rounded-[7px] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === "paste"
                    ? "bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.05)]"
                    : "text-[#56534D] hover:text-[#141413]"
                }`}
              >
                <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Paste SMS / Statement Text</span>
              </button>
            </div>
          </div>

          {/* Document Type Hint Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <label
              htmlFor="xray-doc-type"
              className="text-[11.5px] text-[#56534D] flex items-center gap-2"
            >
              <span>Document hint:</span>
              <select
                id="xray-doc-type"
                value={docTypeHint}
                onChange={(e) =>
                  setDocTypeHint(e.target.value as DocTypeHintValue)
                }
                className="h-8 rounded-[7px] bg-[#FAF9F6] border border-[#E6E3DC] hover:border-[#D3CFC5] px-2.5 text-[12px] text-[#141413] focus:outline-none focus:border-[#141413]"
              >
                {DOC_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="text-[11.5px] text-[#8A867D] font-mono tabular-nums">
              Output language:{" "}
              <span className="text-[#141413] font-medium">{language}</span>
            </div>
          </div>

          {activeTab === "upload" ? (
            <div className="space-y-3.5">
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
                aria-label="Upload financial document file"
                className={`rounded-[10px] border border-dashed px-4 py-8 text-center transition-colors cursor-pointer ${
                  isDragging
                    ? "border-[#141413] bg-[#F3F1EC]"
                    : "border-[#D3CFC5] bg-[#FAF9F6] hover:border-[#141413]"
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

                <div className="mx-auto w-10 h-10 rounded-[9px] bg-white border border-[#E6E3DC] flex items-center justify-center text-[#141413]">
                  <Upload className="h-4 w-4" strokeWidth={1.5} />
                </div>
                <p className="mt-3 text-[13.5px] font-medium text-[#141413]">
                  Drop your PDF statement, checkout screenshot, or receipt photo
                </p>
                <p className="mt-1 text-[12px] text-[#8A867D]">
                  Supports <span className="font-mono">.pdf</span>,{" "}
                  <span className="font-mono">.png</span>,{" "}
                  <span className="font-mono">.jpg</span>,{" "}
                  <span className="font-mono">.jpeg</span>,{" "}
                  <span className="font-mono">.webp</span>, and{" "}
                  <span className="font-mono">.txt</span>
                </p>
              </div>

              {selectedFile && (
                <div className="rounded-[9px] bg-[#F3F1EC] border border-[#E6E3DC] px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileCheck2
                      className="h-4 w-4 text-[#0E7A5F] shrink-0"
                      strokeWidth={1.5}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#141413] truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#8A867D]">
                        {formatFileSize(selectedFile.size)} ·{" "}
                        {selectedFile.type || "Document"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    aria-label="Remove selected file"
                    className="h-7 w-7 rounded-[6px] bg-white border border-[#E6E3DC] hover:border-[#D3CFC5] inline-flex items-center justify-center text-[#56534D] hover:text-[#141413] cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-[11.5px] text-[#8A867D]">
                  Files are parsed via Sarvam Document AI and scored by Sarvam
                  Prism without storing raw credentials.
                </p>
                <button
                  type="button"
                  disabled={!selectedFile || isScanning}
                  onClick={handleUploadSubmit}
                  className="h-10 px-4 rounded-[8px] bg-[#141413] hover:bg-[#2A2927] text-[#FAF9F6] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                >
                  {isScanning ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.5}
                      />
                      <span>Scanning...</span>
                    </>
                  ) : (
                    <>
                      <ScanLine className="h-4 w-4" strokeWidth={1.5} />
                      <span>Scan with Document AI + Prism</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-mono text-[#8A867D] truncate">
                  {sourceLabel
                    ? `Loaded source: ${sourceLabel}`
                    : "Paste bank statement lines, checkout bill text, or forwarded UPI SMS"}
                </span>
                {rawText && (
                  <button
                    type="button"
                    onClick={() => {
                      setRawText("");
                      setSourceLabel("");
                      setActiveDemoId(null);
                    }}
                    className="text-[11.5px] text-[#56534D] hover:text-[#141413] underline underline-offset-2 cursor-pointer shrink-0"
                  >
                    Clear text
                  </button>
                )}
              </div>

              <textarea
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  if (activeDemoId) setActiveDemoId(null);
                }}
                rows={8}
                placeholder={`Paste SMS alerts, Swiggy/Zepto bill breakdown, or bank statement lines here...\n\nExample:\n02-Nov UPI/AUTOPAY/FITPULSE-TRIAL Rs.1.00\n09-Nov UPI/AUTOPAY/FITPULSE-PRO-RENEW Rs.499.00`}
                className="w-full rounded-[10px] bg-[#FAF9F6] border border-[#E6E3DC] focus:border-[#141413] focus:bg-white p-3.5 font-mono text-[12px] leading-relaxed text-[#141413] placeholder:text-[#8A867D] focus:outline-none resize-y"
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-[11.5px] font-mono tabular-nums text-[#8A867D]">
                  {rawText.length.toLocaleString("en-IN")} characters ready
                </span>
                <button
                  type="button"
                  disabled={!rawText.trim() || isScanning}
                  onClick={handlePasteSubmit}
                  className="h-10 px-4 rounded-[8px] bg-[#141413] hover:bg-[#2A2927] text-[#FAF9F6] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                >
                  {isScanning ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.5}
                      />
                      <span>Running Audit...</span>
                    </>
                  ) : (
                    <>
                      <ScanLine className="h-4 w-4" strokeWidth={1.5} />
                      <span>Run Leak Audit</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 3. Live Multi-Step Pipeline Status */}
        {isScanning && (
          <section
            aria-live="polite"
            className="bg-white rounded-[12px] border border-[#D4DBF5] p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-7 w-7 rounded-[7px] bg-[#F0F2FB] border border-[#D4DBF5] inline-flex items-center justify-center text-[#2E3A8C]">
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                </span>
                <div>
                  <h3 className="text-[14px] font-semibold text-[#141413]">
                    Live Sarvam Pipeline Running
                  </h3>
                  <p className="text-[12px] text-[#56534D]">
                    {PIPELINE_STAGES[pipelineStage]?.detail}
                  </p>
                </div>
              </div>
              <span className="font-mono tabular-nums text-[12px] px-2.5 py-1 rounded-[6px] bg-[#F0F2FB] text-[#2E3A8C] border border-[#D4DBF5] self-start sm:self-auto">
                {(elapsedMs / 1000).toFixed(1)}s elapsed
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {PIPELINE_STAGES.map((stage, index) => {
                const isDone = index < pipelineStage;
                const isActive = index === pipelineStage;
                return (
                  <div
                    key={stage.id}
                    className={`rounded-[9px] border px-3 py-2.5 transition-colors ${
                      isActive
                        ? "bg-[#F0F2FB] border-[#D4DBF5]"
                        : isDone
                          ? "bg-[#EEF8F4] border-[#C4E7DB]"
                          : "bg-[#FAF9F6] border-[#E6E3DC]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono tabular-nums text-[10.5px] uppercase tracking-[0.06em] text-[#8A867D]">
                        0{index + 1}
                      </span>
                      {isDone ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-[#0E7A5F]"
                          strokeWidth={1.75}
                        />
                      ) : isActive ? (
                        <Loader2
                          className="h-3.5 w-3.5 text-[#2E3A8C] animate-spin"
                          strokeWidth={1.75}
                        />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-[#D3CFC5]" />
                      )}
                    </div>
                    <div
                      className={`mt-1.5 text-[12.5px] font-medium leading-tight ${
                        isActive
                          ? "text-[#2E3A8C]"
                          : isDone
                            ? "text-[#0E7A5F]"
                            : "text-[#8A867D]"
                      }`}
                    >
                      {stage.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Error Banner with Retry */}
        {scanError && !isScanning && (
          <div
            role="alert"
            className="rounded-[12px] bg-[#FDF2F0] border border-[#F5D0CA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="h-4 w-4 text-[#C43B2B] mt-0.5 shrink-0"
                strokeWidth={1.5}
              />
              <div>
                <div className="text-[13.5px] font-semibold text-[#C43B2B]">
                  Audit could not be completed
                </div>
                <p className="text-[12.5px] text-[#C43B2B]/90 mt-0.5">
                  {scanError}
                </p>
              </div>
            </div>
            {lastRequest && (
              <button
                type="button"
                onClick={handleRetry}
                className="h-8 px-3 rounded-[7px] bg-white border border-[#F5D0CA] hover:border-[#C43B2B] text-[#C43B2B] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Retry Scan</span>
              </button>
            )}
          </div>
        )}

        {/* 4. X-Ray Results Dashboard */}
        {activeResult ? (
          <div ref={resultsSectionRef} className="space-y-6 scroll-mt-20">
            {/* Top Summary & Telemetry Strip */}
            <section className="bg-white rounded-[12px] border border-[#E6E3DC] overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E3DC] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#FAF9F6]/60">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#8A867D]">
                    X-Ray Report
                  </span>
                  <span className="text-[#D3CFC5]">/</span>
                  <span className="text-[13px] font-medium text-[#141413] truncate max-w-[260px] sm:max-w-[380px]">
                    {activeResult.sourceLabel}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-[5px] bg-[#F3F1EC] border border-[#E6E3DC] text-[#56534D]">
                    {DOC_TYPE_LABELS[activeResult.docType]}
                  </span>
                </div>

                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-1 rounded-[6px] bg-[#EEF8F4] text-[#0E7A5F] border border-[#C4E7DB] self-start sm:self-auto hover:bg-[#E2F4EC] transition-colors"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Synced to Overview Dashboard</span>
                </Link>
              </div>

              {/* 3 Primary KPI Cells */}
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E6E3DC]">
                <div className="p-4 sm:p-5">
                  <div className="text-[11px] uppercase tracking-[0.07em] font-medium text-[#8A867D]">
                    Monthly Leak Found
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span
                      className={`font-mono tabular-nums text-[26px] font-semibold tracking-[-0.025em] ${
                        activeResult.totalMonthlyLeakInr > 0
                          ? "text-[#C43B2B]"
                          : "text-[#0E7A5F]"
                      }`}
                    >
                      {formatINR(activeResult.totalMonthlyLeakInr)}
                    </span>
                    <span className="text-[12.5px] text-[#8A867D] font-mono">
                      /mo
                    </span>
                  </div>
                  <div className="mt-1 text-[12px] text-[#56534D] tabular-nums">
                    {formatINR(activeResult.totalMonthlyLeakInr * 12)}/yr
                    recurring drain
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="text-[11px] uppercase tracking-[0.07em] font-medium text-[#8A867D]">
                    One-Time Recoverable
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-mono tabular-nums text-[26px] font-semibold tracking-[-0.025em] text-[#141413]">
                      {formatINR(activeResult.totalOneTimeRecoverableInr)}
                    </span>
                  </div>
                  <div className="mt-1 text-[12px] text-[#56534D]">
                    Fees, overcharges &amp; unclaimed deductions
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="text-[11px] uppercase tracking-[0.07em] font-medium text-[#8A867D]">
                    10-Yr SIP Wealth Impact
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-mono tabular-nums text-[26px] font-semibold tracking-[-0.025em] text-[#B5670E]">
                      {formatINR(activeResult.tenYearSipLostInr)}
                    </span>
                  </div>
                  <div className="mt-1 text-[12px] text-[#56534D]">
                    Compounded at 12% Nifty 50 CAGR
                  </div>
                </div>
              </div>

              {/* Subtle Sarvam Product Attribution & Prism Telemetry Footer */}
              <div className="px-4 sm:px-5 py-3 border-t border-[#E6E3DC] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8A867D] mr-1">
                    <Cpu className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Sarvam Stack:</span>
                  </span>
                  {activeResult.productsUsed.map((tag) => (
                    <span
                      key={tag}
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-[5px] border ${
                        tag === "Sarvam Prism"
                          ? "bg-[#F0F2FB] text-[#2E3A8C] border-[#D4DBF5]"
                          : "bg-white text-[#56534D] border-[#E6E3DC]"
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-[11.5px] font-mono tabular-nums">
                  {activeResult.prismLatencyMs > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-[#F0F2FB] text-[#2E3A8C] border border-[#D4DBF5]">
                      <Activity className="h-3 w-3" strokeWidth={1.5} />
                      <span>Prism {activeResult.prismLatencyMs} ms</span>
                    </span>
                  )}
                  <span className="text-[#8A867D]">
                    {activeResult.leaks.length}{" "}
                    {activeResult.leaks.length === 1 ? "leak" : "leaks"} found
                  </span>
                </div>
              </div>
            </section>

            {/* Quick-Commerce "Convenience Tax X-Ray" Card */}
            {activeResult.convenienceTax && (
              <section
                aria-labelledby="convenience-tax-heading"
                className="bg-white rounded-[12px] border border-[#E6E3DC] p-4 sm:p-5 space-y-4"
              >
                {(() => {
                  const ct = activeResult.convenienceTax;
                  const finalBillInr = ct.itemSubtotalInr + ct.hiddenFeesInr;
                  const itemSharePct =
                    finalBillInr > 0
                      ? Math.round((ct.itemSubtotalInr / finalBillInr) * 100)
                      : 0;
                  const feeSharePct = Math.max(0, 100 - itemSharePct);
                  const isSevereTax = ct.convenienceTaxPercent >= 25;
                  const darkPatternCount = ct.feeItems.filter(
                    (f) => f.isDarkPattern
                  ).length;

                  return (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.08em] font-medium text-[#C43B2B]">
                            <Receipt className="h-3.5 w-3.5" strokeWidth={1.5} />
                            <span>Convenience Tax X-Ray</span>
                          </div>
                          <h3
                            id="convenience-tax-heading"
                            className="text-[16px] font-semibold tracking-[-0.02em] text-[#141413]"
                          >
                            {ct.platform}
                          </h3>
                          <p className="text-[12.5px] text-[#56534D]">
                            {darkPatternCount} drip-pricing / dark-pattern{" "}
                            {darkPatternCount === 1 ? "charge" : "charges"}{" "}
                            identified on top of base item price
                          </p>
                        </div>

                        <div
                          className={`rounded-[10px] border px-3.5 py-2.5 self-start ${
                            isSevereTax
                              ? "bg-[#FDF2F0] border-[#F5D0CA] text-[#C43B2B]"
                              : "bg-[#FEF7EC] border-[#F5DEC0] text-[#B5670E]"
                          }`}
                        >
                          <div className="font-mono tabular-nums text-[24px] font-semibold leading-none tracking-[-0.02em]">
                            {ct.convenienceTaxPercent.toFixed(1)}%
                          </div>
                          <div className="text-[11px] font-medium mt-1">
                            Convenience Tax
                          </div>
                        </div>
                      </div>

                      {/* Item Subtotal vs Hidden Fees Summary Row */}
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="rounded-[9px] bg-[#FAF9F6] border border-[#E6E3DC] px-3 py-2.5">
                          <div className="text-[11px] text-[#8A867D]">
                            Item Subtotal
                          </div>
                          <div className="mt-0.5 font-mono tabular-nums text-[16px] font-semibold text-[#141413]">
                            {formatINR(ct.itemSubtotalInr)}
                          </div>
                        </div>
                        <div className="rounded-[9px] bg-[#FDF2F0] border border-[#F5D0CA] px-3 py-2.5">
                          <div className="text-[11px] text-[#C43B2B]">
                            Hidden Fees
                          </div>
                          <div className="mt-0.5 font-mono tabular-nums text-[16px] font-semibold text-[#C43B2B]">
                            +{formatINR(ct.hiddenFeesInr)}
                          </div>
                        </div>
                        <div className="rounded-[9px] bg-[#F3F1EC] border border-[#E6E3DC] px-3 py-2.5">
                          <div className="text-[11px] text-[#56534D]">
                            Final Bill
                          </div>
                          <div className="mt-0.5 font-mono tabular-nums text-[16px] font-semibold text-[#141413]">
                            {formatINR(finalBillInr)}
                          </div>
                        </div>
                      </div>

                      {/* Stacked Proportion Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11.5px] font-mono tabular-nums">
                          <span className="text-[#141413]">
                            Actual Items ({itemSharePct}%)
                          </span>
                          <span className="text-[#C43B2B] font-medium">
                            Hidden Fees ({feeSharePct}%)
                          </span>
                        </div>
                        <div className="h-3 w-full rounded-[6px] bg-[#F3F1EC] overflow-hidden flex border border-[#E6E3DC]">
                          <div
                            className="h-full bg-[#141413] transition-all duration-300"
                            style={{ width: `${itemSharePct}%` }}
                          />
                          <div
                            className="h-full bg-[#C43B2B] transition-all duration-300"
                            style={{ width: `${feeSharePct}%` }}
                          />
                        </div>
                      </div>

                      {/* Line-by-Line Fee Breakdown */}
                      {ct.feeItems.length > 0 && (
                        <div className="rounded-[10px] border border-[#E6E3DC] overflow-hidden divide-y divide-[#E6E3DC]">
                          <div className="px-3.5 py-2 bg-[#FAF9F6] flex items-center justify-between text-[10.5px] uppercase tracking-[0.07em] font-medium text-[#8A867D]">
                            <span>Fee Line Item</span>
                            <span>Charge</span>
                          </div>
                          {ct.feeItems.map((fee, idx) => (
                            <div
                              key={`${fee.label}-${idx}`}
                              className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                                fee.isDarkPattern ? "bg-[#FDF2F0]/45" : "bg-white"
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="text-[13px] text-[#141413] font-medium">
                                  {fee.label}
                                </span>
                                {fee.isDarkPattern && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-[5px] bg-[#FDF2F0] text-[#C43B2B] border border-[#F5D0CA]">
                                    <AlertTriangle
                                      className="h-3 w-3"
                                      strokeWidth={1.5}
                                    />
                                    <span>Dark Pattern</span>
                                  </span>
                                )}
                              </div>
                              <span className="font-mono tabular-nums text-[13px] font-semibold text-[#C43B2B] shrink-0">
                                +{formatINR(fee.amountInr)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </section>
            )}

            {/* Detected Leaks Queue */}
            <section aria-labelledby="detected-leaks-heading" className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3
                    id="detected-leaks-heading"
                    className="text-[15.5px] font-semibold tracking-[-0.02em] text-[#141413]"
                  >
                    Detected Leaks Queue
                  </h3>
                  <p className="text-[12px] text-[#8A867D] mt-0.5">
                    Every finding is scored by Sarvam Prism with verbatim
                    document evidence and 1-click recovery kit
                  </p>
                </div>
                <span className="font-mono tabular-nums text-[12px] px-2.5 py-1 rounded-[6px] bg-white border border-[#E6E3DC] text-[#56534D] shrink-0">
                  {activeResult.leaks.length} detected
                </span>
              </div>

              {activeResult.leaks.length === 0 ? (
                <div className="bg-white rounded-[12px] border border-[#C4E7DB] p-6 text-center space-y-2">
                  <div className="mx-auto w-9 h-9 rounded-[9px] bg-[#EEF8F4] text-[#0E7A5F] inline-flex items-center justify-center">
                    <ShieldCheck className="h-5 w-5" strokeWidth={1.5} />
                  </div>
                  <div className="text-[14px] font-semibold text-[#141413]">
                    No hidden money leaks detected
                  </div>
                  <p className="text-[12.5px] text-[#56534D] max-w-md mx-auto">
                    Sarvam 105B and Prism audited this document and found no
                    suspicious AutoPay traps, dark-pattern fees, or billing
                    overcharges.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeResult.leaks.map((scannedLeak) => {
                    const liveLeak =
                      storeLeakById.get(scannedLeak.id) ?? scannedLeak;
                    const categoryMeta = LEAK_CATEGORY_META[liveLeak.category];
                    const severityBadge = getSeverityBadge(
                      liveLeak.prism.severityLabel
                    );
                    const statusBadge = getStatusBadge(liveLeak.status);

                    return (
                      <article
                        key={liveLeak.id}
                        className="bg-white rounded-[12px] border border-[#E6E3DC] hover:border-[#D3CFC5] transition-colors p-4 sm:p-5"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                          {/* Left Main Audit Detail */}
                          <div className="space-y-3 min-w-0 flex-1">
                            {/* Pill Row */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[11px] font-medium px-2 py-0.5 rounded-[5px] border ${getCategoryPillClasses(
                                  liveLeak.category
                                )}`}
                              >
                                {categoryMeta.label}
                              </span>
                              <span
                                className={`text-[11px] font-medium px-2 py-0.5 rounded-[5px] border ${severityBadge.className}`}
                              >
                                {severityBadge.label}
                              </span>
                              {statusBadge && (
                                <span
                                  className={`text-[11px] font-medium px-2 py-0.5 rounded-[5px] border ${statusBadge.className}`}
                                >
                                  {statusBadge.label}
                                </span>
                              )}
                              <span className="text-[11.5px] text-[#8A867D] ml-0.5">
                                {liveLeak.merchant}
                              </span>
                              {liveLeak.transactionRef && (
                                <span className="font-mono text-[11px] text-[#8A867D] bg-[#FAF9F6] border border-[#E6E3DC] px-1.5 py-0.5 rounded-[4px]">
                                  Ref: {liveLeak.transactionRef}
                                </span>
                              )}
                            </div>

                            {/* Title & Summary */}
                            <div>
                              <h4 className="text-[15px] font-semibold tracking-[-0.015em] text-[#141413] leading-snug">
                                {liveLeak.title}
                              </h4>
                              <p className="mt-1 text-[13px] text-[#56534D] leading-relaxed">
                                {liveLeak.summary}
                              </p>
                            </div>

                            {/* Verbatim Evidence Quote */}
                            <div className="rounded-[8px] bg-[#F3F1EC] border border-[#E6E3DC] px-3 py-2">
                              <div className="text-[10px] uppercase tracking-[0.07em] font-medium text-[#8A867D] mb-0.5">
                                Verbatim Evidence
                              </div>
                              <p className="font-mono text-[11.5px] text-[#141413] leading-relaxed break-words">
                                &ldquo;{liveLeak.evidenceSnippet}&rdquo;
                              </p>
                            </div>

                            {/* Indian Rule Hint */}
                            <div className="flex items-start gap-2 text-[12px] text-[#56534D]">
                              <Landmark
                                className="h-3.5 w-3.5 text-[#2E3A8C] mt-0.5 shrink-0"
                                strokeWidth={1.5}
                              />
                              <span>
                                <span className="font-medium text-[#141413]">
                                  Indian Consumer Rule:{" "}
                                </span>
                                {liveLeak.indianRuleHint}
                              </span>
                            </div>

                            {/* 3 Micro Prism Calibrated Probability Bars */}
                            <div className="pt-2 border-t border-[#E6E3DC] grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <PrismProbabilityBar
                                label="Prism Leak Confidence"
                                value={liveLeak.prism.isLeakProb}
                              />
                              <PrismProbabilityBar
                                label="Trap / Overcharge"
                                value={liveLeak.prism.overchargeOrTrapProb}
                              />
                              <PrismProbabilityBar
                                label="Recoverable"
                                value={liveLeak.prism.recoverabilityProb}
                              />
                            </div>
                          </div>

                          {/* Right Financial & Action Column */}
                          <div className="lg:w-[210px] shrink-0 lg:border-l lg:border-[#E6E3DC] lg:pl-5 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#E6E3DC] flex flex-row lg:flex-col items-center lg:items-end justify-between gap-3">
                            <div className="text-left lg:text-right">
                              <div className="text-[11px] uppercase tracking-[0.06em] text-[#8A867D] font-medium">
                                {liveLeak.isRecurringMonthly
                                  ? "Recurring Drain"
                                  : "One-Time Leak"}
                              </div>
                              <div className="mt-0.5 flex items-baseline lg:justify-end gap-1">
                                <span className="font-mono tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[#C43B2B]">
                                  {formatINR(liveLeak.amountInr)}
                                </span>
                                {liveLeak.isRecurringMonthly && (
                                  <span className="font-mono text-[12px] text-[#8A867D]">
                                    /mo
                                  </span>
                                )}
                              </div>
                              <div className="font-mono tabular-nums text-[12px] text-[#56534D] mt-0.5">
                                {formatINR(liveLeak.annualizedDrainInr)}/yr
                                impact
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => openRecoveryDrawer(liveLeak)}
                              className="h-9 px-3.5 lg:w-full rounded-[8px] bg-[#141413] hover:bg-[#2A2927] text-[#FAF9F6] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                            >
                              <span>Vasooli Kit</span>
                              <ArrowRight
                                className="h-3.5 w-3.5"
                                strokeWidth={1.5}
                              />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Auto-Detected Warranty & Return Vault */}
            {activeResult.warranties.length > 0 && (
              <section
                aria-labelledby="warranty-vault-heading"
                className="bg-white rounded-[12px] border border-[#E6E3DC] overflow-hidden"
              >
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E3DC] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock
                      className="h-4 w-4 text-[#B5670E]"
                      strokeWidth={1.5}
                    />
                    <div>
                      <h3
                        id="warranty-vault-heading"
                        className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#141413]"
                      >
                        Auto-Detected Warranty &amp; Return Vault
                      </h3>
                      <p className="text-[12px] text-[#8A867D]">
                        Return windows and manufacturer warranty deadlines
                        extracted automatically
                      </p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-[11.5px] px-2 py-0.5 rounded-[5px] bg-[#FAF9F6] border border-[#E6E3DC] text-[#56534D]">
                    {activeResult.warranties.length}{" "}
                    {activeResult.warranties.length === 1 ? "item" : "items"}
                  </span>
                </div>

                <div className="divide-y divide-[#E6E3DC]">
                  {activeResult.warranties.map((item) => {
                    const hasActiveReturnWindow = item.daysLeftReturn > 0;
                    return (
                      <div
                        key={item.id}
                        className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[14px] font-semibold text-[#141413] truncate">
                            {item.productName}
                          </div>
                          <div className="text-[12px] text-[#56534D] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>{item.merchant}</span>
                            <span className="text-[#D3CFC5]">·</span>
                            <span className="font-mono tabular-nums">
                              Purchased {item.purchaseDate}
                            </span>
                            <span className="text-[#D3CFC5]">·</span>
                            <span className="font-mono tabular-nums">
                              Warranty till {item.warrantyUntil}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <span className="font-mono tabular-nums text-[14.5px] font-semibold text-[#141413]">
                            {formatINR(item.amountInr)}
                          </span>
                          {hasActiveReturnWindow ? (
                            <span className="font-mono tabular-nums text-[11.5px] font-medium px-2.5 py-1 rounded-[6px] bg-[#FEF7EC] text-[#B5670E] border border-[#F5DEC0]">
                              {item.daysLeftReturn}{" "}
                              {item.daysLeftReturn === 1 ? "day" : "days"} left
                              to return
                            </span>
                          ) : (
                            <span className="font-mono tabular-nums text-[11.5px] font-medium px-2.5 py-1 rounded-[6px] bg-[#EEF8F4] text-[#0E7A5F] border border-[#C4E7DB]">
                              Warranty active · {item.warrantyUntil}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        ) : (
          !isScanning && (
            <section className="rounded-[12px] bg-[#F3F1EC] border border-[#E6E3DC] p-6 text-center space-y-2">
              <div className="mx-auto w-9 h-9 rounded-[9px] bg-white border border-[#E6E3DC] inline-flex items-center justify-center text-[#56534D]">
                <ScanLine className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <h3 className="text-[14px] font-semibold text-[#141413]">
                Ready to run your first forensic X-Ray
              </h3>
              <p className="text-[12.5px] text-[#56534D] max-w-md mx-auto">
                Click any one-click Indian demo pack above or upload a PDF bank
                statement, Swiggy/Zepto checkout screenshot, or clinic bill to
                surface hidden leaks.
              </p>
            </section>
          )
        )}
      </div>
    </AppShell>
  );
}
