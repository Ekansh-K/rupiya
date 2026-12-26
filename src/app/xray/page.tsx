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
    return "bg-[#FBF0EE] text-[#B33A2A] border-[#EFCBC5]";
  }
  if (tone === "warn") {
    return "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]";
  }
  return "bg-[#E7F0EE] text-[#284B45] border-[#BFD7D2]";
}

function getSeverityBadge(severity: PrismLeakScores["severityLabel"]): {
  label: string;
  className: string;
} {
  switch (severity) {
    case "critical":
      return {
        label: "Critical",
        className: "bg-[#FBF0EE] text-[#B33A2A] border-[#EFCBC5]",
      };
    case "high":
      return {
        label: "High",
        className: "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]",
      };
    case "medium":
      return {
        label: "Medium",
        className: "bg-[#E9E6DD] text-[#3F4F45] border-[#D8D5CA]",
      };
    default:
      return {
        label: "Low",
        className: "bg-[#EBF2EA] text-[#3A5A40] border-[#C5D7C2]",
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
      className: "bg-[#EBF2EA] text-[#3A5A40] border-[#C5D7C2]",
    };
  }
  if (status === "disputed") {
    return {
      label: "Disputed",
      className: "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]",
    };
  }
  if (status === "dismissed") {
    return {
      label: "Dismissed",
      className: "bg-[#E9E6DD] text-[#68756A] border-[#D8D5CA]",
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
        <span className="text-[#3F4F45] truncate">{label}</span>
        <span className="font-mono tabular-nums font-semibold text-[#284B45] shrink-0">
          {pct}%
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#E7F0EE] border border-[#BFD7D2]/80 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#284B45] transition-all duration-300"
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
          className="h-10 sm:h-9 px-3 rounded-[9px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] text-[13px] font-medium text-[#16221B] inline-flex items-center gap-1.5 transition-colors"
        >
          <span>Overview</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-[#3F4F45]" strokeWidth={1.6} />
        </Link>
      }
    >
      <div className="space-y-6">
        {/* 1. One-Click Indian Demo Packs Section */}
        <section aria-labelledby="demo-packs-heading" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.09em] font-semibold text-[#68756A]">
                One-Click Indian Audit Packs
              </div>
              <h2
                id="demo-packs-heading"
                className="font-display text-[19px] sm:text-[21px] font-semibold tracking-[-0.02em] text-[#16221B] mt-0.5 leading-snug"
              >
                Test live Rupiya X-Ray on real Indian billing traps
              </h2>
            </div>
            <p className="text-[12px] text-[#68756A]">
              Loads document text &amp; triggers live{" "}
              <span className="text-[#344E41] font-semibold">105B + Prism</span>{" "}
              audit in one tap
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DEMO_XRAY_PACKS.map((pack) => {
              const isActivePack = activeDemoId === pack.id;
              const isThisScanning = isScanning && isActivePack;
              return (
                <div
                  key={pack.id}
                  className={`bg-[#FDFCF9] rounded-[14px] border p-4 flex flex-col justify-between gap-3.5 transition-colors min-w-0 ${
                    isActivePack
                      ? "border-[#16221B] ring-1 ring-[#344E41] shadow-[0_2px_8px_rgba(22,34,27,0.07)]"
                      : "border-[#D8D5CA] hover:border-[#B8C0A8]"
                  }`}
                >
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#16221B] leading-snug">
                          {pack.title}
                        </h3>
                        <p className="text-[12.5px] text-[#3F4F45] mt-1 leading-relaxed">
                          {pack.subtitle}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-[6px] border whitespace-nowrap ${
                          pack.id === "zepto-swiggy-checkout"
                            ? "bg-[#FBF0EE] text-[#B33A2A] border-[#EFCBC5]"
                            : pack.id === "hospital-restaurant-bill"
                              ? "bg-[#FAF3E6] text-[#9E5D14] border-[#EAD4B0]"
                              : pack.id === "upi-sms-alerts"
                                ? "bg-[#E7F0EE] text-[#284B45] border-[#BFD7D2]"
                                : "bg-[#E9E6DD] text-[#16221B] border-[#D8D5CA]"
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
                          className="inline-flex items-center max-w-full rounded-[6px] bg-[#F4F2EC] border border-[#D8D5CA] px-2 py-0.5 text-[11px] text-[#3F4F45] truncate"
                        >
                          {highlight}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#D8D5CA] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="text-[11px] font-mono text-[#68756A] truncate">
                      {pack.sourceLabel}
                    </span>
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => handleRunDemoPack(pack)}
                      className={`shrink-0 w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-3.5 rounded-[9px] text-[13px] sm:text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                        isActivePack
                          ? "bg-[#16221B] text-[#F4F2EC] hover:bg-[#22352B]"
                          : "bg-[#F4F2EC] border border-[#B8C0A8] hover:border-[#16221B] hover:bg-[#E9E6DD] text-[#16221B]"
                      }`}
                    >
                      {isThisScanning ? (
                        <>
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            strokeWidth={1.75}
                          />
                          <span>Auditing...</span>
                        </>
                      ) : (
                        <>
                          <ScanLine className="h-3.5 w-3.5" strokeWidth={1.6} />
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
          className="editorial-card p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2
                id="workbench-heading"
                className="font-display text-[18px] sm:text-[19px] font-semibold tracking-[-0.02em] text-[#16221B]"
              >
                Document &amp; SMS Audit Workbench
              </h2>
              <p className="text-[12px] text-[#68756A] mt-0.5">
                Upload PDFs, checkout screenshots, handwritten clinic bills, or
                paste bank/UPI alerts
              </p>
            </div>

            {/* Segmented Mode Toggle */}
            <div
              role="tablist"
              aria-label="Input mode"
              className="grid grid-cols-2 w-full sm:w-auto p-1 rounded-[10px] bg-[#E9E6DD] border border-[#D8D5CA]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "upload"}
                onClick={() => setActiveTab("upload")}
                className={`min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-[8px] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === "upload"
                    ? "bg-[#FDFCF9] text-[#16221B] shadow-[0_1px_2px_rgba(22,34,27,0.06)]"
                    : "text-[#3F4F45] hover:text-[#16221B]"
                }`}
              >
                <Upload className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                <span className="truncate">Upload PDF / Photo</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "paste"}
                onClick={() => setActiveTab("paste")}
                className={`min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-[8px] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === "paste"
                    ? "bg-[#FDFCF9] text-[#16221B] shadow-[0_1px_2px_rgba(22,34,27,0.06)]"
                    : "text-[#3F4F45] hover:text-[#16221B]"
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                <span className="truncate">Paste SMS / Text</span>
              </button>
            </div>
          </div>

          {/* Document Type Hint Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <label
              htmlFor="xray-doc-type"
              className="text-[12px] text-[#3F4F45] flex flex-wrap items-center gap-2"
            >
              <span className="shrink-0">Document hint:</span>
              <select
                id="xray-doc-type"
                value={docTypeHint}
                onChange={(e) =>
                  setDocTypeHint(e.target.value as DocTypeHintValue)
                }
                className="flex-1 sm:flex-none min-h-[40px] sm:min-h-[34px] rounded-[8px] bg-[#F4F2EC] border border-[#D8D5CA] hover:border-[#B8C0A8] px-2.5 text-[12.5px] text-[#16221B] focus:outline-none focus:border-[#344E41]"
              >
                {DOC_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="text-[11.5px] text-[#68756A] font-mono tabular-nums">
              Output language:{" "}
              <span className="text-[#16221B] font-semibold">{language}</span>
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
                className={`rounded-[12px] border border-dashed px-4 py-8 text-center transition-colors cursor-pointer ${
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

                <div className="mx-auto w-11 h-11 rounded-[11px] bg-[#FDFCF9] border border-[#D8D5CA] flex items-center justify-center text-[#344E41]">
                  <Upload className="h-5 w-5" strokeWidth={1.6} />
                </div>
                <p className="mt-3 text-[13.5px] font-medium text-[#16221B]">
                  Tap or drop your PDF statement, checkout screenshot, or receipt
                </p>
                <p className="mt-1 text-[12px] text-[#68756A]">
                  Supports <span className="font-mono">.pdf</span>,{" "}
                  <span className="font-mono">.png</span>,{" "}
                  <span className="font-mono">.jpg</span>,{" "}
                  <span className="font-mono">.jpeg</span>,{" "}
                  <span className="font-mono">.webp</span>, and{" "}
                  <span className="font-mono">.txt</span>
                </p>
              </div>

              {selectedFile && (
                <div className="rounded-[10px] bg-[#E9E6DD] border border-[#D8D5CA] px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileCheck2
                      className="h-4 w-4 text-[#3A5A40] shrink-0"
                      strokeWidth={1.75}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#16221B] truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#68756A]">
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
                    className="h-9 w-9 sm:h-7 sm:w-7 rounded-[7px] bg-[#FDFCF9] border border-[#D8D5CA] hover:border-[#B8C0A8] inline-flex items-center justify-center text-[#3F4F45] hover:text-[#16221B] cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.6} />
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-[11.5px] text-[#68756A]">
                  Files are parsed via Sarvam Document AI and scored by Sarvam
                  Prism without storing raw credentials.
                </p>
                <button
                  type="button"
                  disabled={!selectedFile || isScanning}
                  onClick={handleUploadSubmit}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-4 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                >
                  {isScanning ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.75}
                      />
                      <span>Scanning...</span>
                    </>
                  ) : (
                    <>
                      <ScanLine className="h-4 w-4" strokeWidth={1.6} />
                      <span>Scan with Document AI + Prism</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-mono text-[#68756A] truncate">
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
                    className="text-[12px] text-[#3F4F45] hover:text-[#16221B] underline underline-offset-2 cursor-pointer shrink-0 py-1"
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
                rows={7}
                placeholder={`Paste SMS alerts, Swiggy/Zepto bill breakdown, or bank statement lines here...\n\nExample:\n02-Nov UPI/AUTOPAY/FITPULSE-TRIAL Rs.1.00\n09-Nov UPI/AUTOPAY/FITPULSE-PRO-RENEW Rs.499.00`}
                className="w-full rounded-[10px] bg-[#F4F2EC] border border-[#D8D5CA] focus:border-[#344E41] focus:bg-[#FDFCF9] p-3.5 font-mono text-[12px] leading-relaxed text-[#16221B] placeholder:text-[#68756A] focus:outline-none resize-y"
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-[11.5px] font-mono tabular-nums text-[#68756A]">
                  {rawText.length.toLocaleString("en-IN")} characters ready
                </span>
                <button
                  type="button"
                  disabled={!rawText.trim() || isScanning}
                  onClick={handlePasteSubmit}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-4 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                >
                  {isScanning ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.75}
                      />
                      <span>Running Audit...</span>
                    </>
                  ) : (
                    <>
                      <ScanLine className="h-4 w-4" strokeWidth={1.6} />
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
            className="bg-[#FDFCF9] rounded-[14px] border border-[#BFD7D2] p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-[8px] bg-[#E7F0EE] border border-[#BFD7D2] inline-flex items-center justify-center text-[#284B45] shrink-0">
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="text-[14px] font-semibold text-[#16221B]">
                    Live Sarvam Pipeline Running
                  </h3>
                  <p className="text-[12px] text-[#3F4F45]">
                    {PIPELINE_STAGES[pipelineStage]?.detail}
                  </p>
                </div>
              </div>
              <span className="font-mono tabular-nums text-[12px] px-2.5 py-1 rounded-[7px] bg-[#E7F0EE] text-[#284B45] border border-[#BFD7D2] self-start sm:self-auto">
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
                    className={`rounded-[10px] border px-3 py-2.5 transition-colors ${
                      isActive
                        ? "bg-[#E7F0EE] border-[#BFD7D2]"
                        : isDone
                          ? "bg-[#EBF2EA] border-[#C5D7C2]"
                          : "bg-[#F4F2EC] border-[#D8D5CA]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono tabular-nums text-[10.5px] uppercase tracking-[0.06em] text-[#68756A]">
                        0{index + 1}
                      </span>
                      {isDone ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-[#3A5A40]"
                          strokeWidth={1.75}
                        />
                      ) : isActive ? (
                        <Loader2
                          className="h-3.5 w-3.5 text-[#284B45] animate-spin"
                          strokeWidth={1.75}
                        />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-[#B8C0A8]" />
                      )}
                    </div>
                    <div
                      className={`mt-1.5 text-[12.5px] font-medium leading-tight ${
                        isActive
                          ? "text-[#284B45]"
                          : isDone
                            ? "text-[#3A5A40]"
                            : "text-[#68756A]"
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
            className="rounded-[14px] bg-[#FBF0EE] border border-[#EFCBC5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="h-4 w-4 text-[#B33A2A] mt-0.5 shrink-0"
                strokeWidth={1.75}
              />
              <div>
                <div className="text-[13.5px] font-semibold text-[#B33A2A]">
                  Audit could not be completed
                </div>
                <p className="text-[12.5px] text-[#B33A2A]/90 mt-0.5">
                  {scanError}
                </p>
              </div>
            </div>
            {lastRequest && (
              <button
                type="button"
                onClick={handleRetry}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-[34px] px-3.5 rounded-[8px] bg-[#FDFCF9] border border-[#EFCBC5] hover:border-[#B33A2A] text-[#B33A2A] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>Retry Scan</span>
              </button>
            )}
          </div>
        )}

        {/* 4. X-Ray Results Dashboard */}
        {activeResult ? (
          <div ref={resultsSectionRef} className="space-y-6 scroll-mt-20">
            {/* Top Summary & Telemetry Strip */}
            <section className="editorial-card overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#D8D5CA] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#F4F2EC]/70">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-[10.5px] uppercase tracking-[0.08em] font-semibold text-[#68756A]">
                    X-Ray Report
                  </span>
                  <span className="text-[#B8C0A8]">/</span>
                  <span className="text-[13px] font-semibold text-[#16221B] truncate max-w-[230px] sm:max-w-[380px]">
                    {activeResult.sourceLabel}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-[6px] bg-[#E9E6DD] border border-[#D8D5CA] text-[#3F4F45]">
                    {DOC_TYPE_LABELS[activeResult.docType]}
                  </span>
                </div>

                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-1 rounded-[7px] bg-[#EBF2EA] text-[#3A5A40] border border-[#C5D7C2] self-start sm:self-auto hover:bg-[#DFEBDD] transition-colors"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Synced to Overview Dashboard</span>
                </Link>
              </div>

              {/* 3 Primary KPI Cells */}
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#D8D5CA]">
                <div className="p-4 sm:p-5">
                  <div className="text-[11px] uppercase tracking-[0.07em] font-semibold text-[#68756A]">
                    Monthly Leak Found
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span
                      className={`font-display tabular-nums text-[28px] sm:text-[30px] font-semibold tracking-[-0.025em] leading-none ${
                        activeResult.totalMonthlyLeakInr > 0
                          ? "text-[#B33A2A]"
                          : "text-[#3A5A40]"
                      }`}
                    >
                      {formatINR(activeResult.totalMonthlyLeakInr)}
                    </span>
                    <span className="text-[12.5px] text-[#68756A] font-mono">
                      /mo
                    </span>
                  </div>
                  <div className="mt-1.5 text-[12px] text-[#3F4F45] tabular-nums">
                    {formatINR(activeResult.totalMonthlyLeakInr * 12)}/yr
                    recurring drain
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="text-[11px] uppercase tracking-[0.07em] font-semibold text-[#68756A]">
                    One-Time Recoverable
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-display tabular-nums text-[28px] sm:text-[30px] font-semibold tracking-[-0.025em] leading-none text-[#16221B]">
                      {formatINR(activeResult.totalOneTimeRecoverableInr)}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[12px] text-[#3F4F45]">
                    Fees, overcharges &amp; unclaimed deductions
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="text-[11px] uppercase tracking-[0.07em] font-semibold text-[#68756A]">
                    10-Yr SIP Wealth Impact
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-display tabular-nums text-[28px] sm:text-[30px] font-semibold tracking-[-0.025em] leading-none text-[#9E5D14]">
                      {formatINR(activeResult.tenYearSipLostInr)}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[12px] text-[#3F4F45]">
                    Compounded at 12% Nifty 50 CAGR
                  </div>
                </div>
              </div>

              {/* Subtle Sarvam Product Attribution & Prism Telemetry Footer */}
              <div className="px-4 sm:px-5 py-3 border-t border-[#D8D5CA] bg-[#F4F2EC] flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#68756A] mr-1">
                    <Cpu className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>Sarvam Stack:</span>
                  </span>
                  {activeResult.productsUsed.map((tag) => (
                    <span
                      key={tag}
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-[5px] border ${
                        tag === "Sarvam Prism"
                          ? "bg-[#E7F0EE] text-[#284B45] border-[#BFD7D2]"
                          : "bg-[#FDFCF9] text-[#3F4F45] border-[#D8D5CA]"
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-[11.5px] font-mono tabular-nums">
                  {activeResult.prismLatencyMs > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-[#E7F0EE] text-[#284B45] border border-[#BFD7D2]">
                      <Activity className="h-3 w-3" strokeWidth={1.6} />
                      <span>Prism {activeResult.prismLatencyMs} ms</span>
                    </span>
                  )}
                  <span className="text-[#68756A]">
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
                className="editorial-card overflow-hidden"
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
                      {/* Rich Deep Pine Header */}
                      <div className="p-4 sm:p-5 bg-gradient-to-br from-[#22352B] to-[#16221B] border-b border-[#344E41] text-[#F4F2EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                        <div className="space-y-1 min-w-0">
                          <div className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.09em] font-semibold text-[#A3B18A]">
                            <Receipt className="h-3.5 w-3.5" strokeWidth={1.6} />
                            <span>Convenience Tax X-Ray</span>
                          </div>
                          <h3
                            id="convenience-tax-heading"
                            className="font-display text-[19px] sm:text-[21px] font-semibold tracking-[-0.02em] text-[#F4F2EC] leading-snug"
                          >
                            {ct.platform}
                          </h3>
                          <p className="text-[12.5px] text-[#DAD7CD] leading-relaxed">
                            {darkPatternCount} drip-pricing / dark-pattern{" "}
                            {darkPatternCount === 1 ? "charge" : "charges"}{" "}
                            identified on top of base item price
                          </p>
                        </div>

                        <div
                          className={`rounded-[12px] border px-4 py-2.5 self-start sm:self-center shrink-0 ${
                            isSevereTax
                              ? "bg-[#B33A2A]/25 border-[#EFCBC5]/40 text-[#FBF0EE]"
                              : "bg-[#9E5D14]/25 border-[#EAD4B0]/40 text-[#FAF3E6]"
                          }`}
                        >
                          <div className="font-display tabular-nums text-[26px] font-semibold leading-none tracking-[-0.02em]">
                            {ct.convenienceTaxPercent.toFixed(1)}%
                          </div>
                          <div className="text-[11px] font-medium mt-1 text-[#DAD7CD]">
                            Convenience Tax
                          </div>
                        </div>
                      </div>

                      <div className="p-4 sm:p-5 space-y-4">
                        {/* Item Subtotal vs Hidden Fees Summary Row — Zero overflow on 360px */}
                        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                          <div className="rounded-[10px] bg-[#EBF2EA]/70 border border-[#C5D7C2] px-2.5 sm:px-3.5 py-2.5 min-w-0">
                            <div className="text-[10.5px] sm:text-[11px] text-[#3A5A40] font-medium truncate">
                              Item Subtotal
                            </div>
                            <div className="mt-0.5 font-display tabular-nums text-[15px] sm:text-[18px] font-semibold text-[#16221B] truncate">
                              {formatINR(ct.itemSubtotalInr)}
                            </div>
                          </div>
                          <div className="rounded-[10px] bg-[#FBF0EE] border border-[#EFCBC5] px-2.5 sm:px-3.5 py-2.5 min-w-0">
                            <div className="text-[10.5px] sm:text-[11px] text-[#B33A2A] font-medium truncate">
                              Hidden Fees
                            </div>
                            <div className="mt-0.5 font-display tabular-nums text-[15px] sm:text-[18px] font-semibold text-[#B33A2A] truncate">
                              +{formatINR(ct.hiddenFeesInr)}
                            </div>
                          </div>
                          <div className="rounded-[10px] bg-[#E9E6DD] border border-[#D8D5CA] px-2.5 sm:px-3.5 py-2.5 min-w-0">
                            <div className="text-[10.5px] sm:text-[11px] text-[#3F4F45] font-medium truncate">
                              Final Bill
                            </div>
                            <div className="mt-0.5 font-display tabular-nums text-[15px] sm:text-[18px] font-semibold text-[#16221B] truncate">
                              {formatINR(finalBillInr)}
                            </div>
                          </div>
                        </div>

                        {/* Crisp Forest vs Danger Proportion Bar */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11.5px] font-mono tabular-nums">
                            <span className="text-[#3A5A40] font-medium truncate">
                              Actual Items ({itemSharePct}%)
                            </span>
                            <span className="text-[#B33A2A] font-semibold shrink-0">
                              Hidden Fees ({feeSharePct}%)
                            </span>
                          </div>
                          <div className="h-3.5 w-full rounded-[7px] bg-[#E9E6DD] overflow-hidden flex border border-[#D8D5CA]">
                            <div
                              className="h-full bg-[#3A5A40] transition-all duration-300"
                              style={{ width: `${itemSharePct}%` }}
                            />
                            <div
                              className="h-full bg-[#B33A2A] transition-all duration-300"
                              style={{ width: `${feeSharePct}%` }}
                            />
                          </div>
                        </div>

                        {/* Line-by-Line Fee Breakdown */}
                        {ct.feeItems.length > 0 && (
                          <div className="rounded-[10px] border border-[#D8D5CA] overflow-hidden divide-y divide-[#D8D5CA]">
                            <div className="px-3.5 py-2 bg-[#F4F2EC] flex items-center justify-between text-[10.5px] uppercase tracking-[0.07em] font-semibold text-[#68756A]">
                              <span>Fee Line Item</span>
                              <span>Charge</span>
                            </div>
                            {ct.feeItems.map((fee, idx) => (
                              <div
                                key={`${fee.label}-${idx}`}
                                className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                                  fee.isDarkPattern
                                    ? "bg-[#FBF0EE]/55"
                                    : "bg-[#FDFCF9]"
                                }`}
                              >
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  <span className="text-[13px] text-[#16221B] font-medium break-words">
                                    {fee.label}
                                  </span>
                                  {fee.isDarkPattern && (
                                    <span className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-[5px] bg-[#FBF0EE] text-[#B33A2A] border border-[#EFCBC5]">
                                      <AlertTriangle
                                        className="h-3 w-3"
                                        strokeWidth={1.6}
                                      />
                                      <span>Dark Pattern</span>
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono tabular-nums text-[13px] font-semibold text-[#B33A2A] shrink-0">
                                  +{formatINR(fee.amountInr)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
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
                    className="font-display text-[19px] sm:text-[20px] font-semibold tracking-[-0.02em] text-[#16221B]"
                  >
                    Detected Leaks Queue
                  </h3>
                  <p className="text-[12px] text-[#68756A] mt-0.5">
                    Every finding is scored by Sarvam Prism with verbatim
                    document evidence and 1-tap recovery kit
                  </p>
                </div>
                <span className="font-mono tabular-nums text-[12px] px-2.5 py-1 rounded-[7px] bg-[#FDFCF9] border border-[#D8D5CA] text-[#3F4F45] shrink-0">
                  {activeResult.leaks.length} detected
                </span>
              </div>

              {activeResult.leaks.length === 0 ? (
                <div className="bg-[#FDFCF9] rounded-[14px] border border-[#C5D7C2] p-6 text-center space-y-2">
                  <div className="mx-auto w-10 h-10 rounded-[10px] bg-[#EBF2EA] text-[#3A5A40] inline-flex items-center justify-center">
                    <ShieldCheck className="h-5 w-5" strokeWidth={1.6} />
                  </div>
                  <div className="font-display text-[16px] font-semibold text-[#16221B]">
                    No hidden money leaks detected
                  </div>
                  <p className="text-[12.5px] text-[#3F4F45] max-w-md mx-auto">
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
                        className="editorial-card hover:border-[#B8C0A8] transition-colors p-4 sm:p-5"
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
                              <span className="text-[11.5px] text-[#68756A] ml-0.5">
                                {liveLeak.merchant}
                              </span>
                              {liveLeak.transactionRef && (
                                <span className="font-mono text-[11px] text-[#68756A] bg-[#F4F2EC] border border-[#D8D5CA] px-1.5 py-0.5 rounded-[4px]">
                                  Ref: {liveLeak.transactionRef}
                                </span>
                              )}
                            </div>

                            {/* Title & Summary */}
                            <div>
                              <h4 className="text-[15.5px] font-semibold tracking-[-0.015em] text-[#16221B] leading-snug">
                                {liveLeak.title}
                              </h4>
                              <p className="mt-1 text-[13px] text-[#3F4F45] leading-relaxed">
                                {liveLeak.summary}
                              </p>
                            </div>

                            {/* Verbatim Evidence Quote */}
                            <div className="rounded-[9px] bg-[#E9E6DD] border border-[#D8D5CA] px-3 py-2.5">
                              <div className="text-[10px] uppercase tracking-[0.07em] font-semibold text-[#68756A] mb-0.5">
                                Verbatim Evidence
                              </div>
                              <p className="font-mono text-[11.5px] text-[#16221B] leading-relaxed break-words">
                                &ldquo;{liveLeak.evidenceSnippet}&rdquo;
                              </p>
                            </div>

                            {/* Indian Rule Hint */}
                            <div className="flex items-start gap-2 text-[12px] text-[#3F4F45]">
                              <Landmark
                                className="h-3.5 w-3.5 text-[#284B45] mt-0.5 shrink-0"
                                strokeWidth={1.6}
                              />
                              <span>
                                <span className="font-semibold text-[#16221B]">
                                  Indian Consumer Rule:{" "}
                                </span>
                                {liveLeak.indianRuleHint}
                              </span>
                            </div>

                            {/* 3 Micro Prism Calibrated Probability Bars */}
                            <div className="pt-2.5 border-t border-[#D8D5CA] grid grid-cols-1 sm:grid-cols-3 gap-3">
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

                          {/* Right Financial & Action Column — Full-Width Tap-Friendly on Mobile */}
                          <div className="lg:w-[216px] shrink-0 lg:border-l lg:border-[#D8D5CA] lg:pl-5 pt-3.5 lg:pt-0 border-t lg:border-t-0 border-[#D8D5CA] flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3">
                            <div className="flex items-baseline justify-between sm:block text-left lg:text-right">
                              <div>
                                <div className="text-[10.5px] uppercase tracking-[0.07em] text-[#68756A] font-semibold">
                                  {liveLeak.isRecurringMonthly
                                    ? "Recurring Drain"
                                    : "One-Time Leak"}
                                </div>
                                <div className="mt-0.5 flex items-baseline lg:justify-end gap-1">
                                  <span className="font-display tabular-nums text-[24px] font-semibold tracking-[-0.02em] text-[#B33A2A] leading-none">
                                    {formatINR(liveLeak.amountInr)}
                                  </span>
                                  {liveLeak.isRecurringMonthly && (
                                    <span className="font-mono text-[12px] text-[#68756A]">
                                      /mo
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="font-mono tabular-nums text-[12px] text-[#3F4F45] sm:mt-1">
                                {formatINR(liveLeak.annualizedDrainInr)}/yr
                                impact
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => openRecoveryDrawer(liveLeak)}
                              className="w-full sm:w-auto lg:w-full min-h-[44px] px-4 rounded-[9px] bg-[#16221B] hover:bg-[#22352B] text-[#F4F2EC] text-[13.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                            >
                              <span>Vasooli Kit</span>
                              <ArrowRight
                                className="h-4 w-4 text-[#A3B18A]"
                                strokeWidth={1.75}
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
                className="editorial-card overflow-hidden"
              >
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#D8D5CA] flex items-center justify-between gap-2 bg-[#F4F2EC]/60">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CalendarClock
                      className="h-4 w-4 text-[#9E5D14] shrink-0"
                      strokeWidth={1.6}
                    />
                    <div className="min-w-0">
                      <h3
                        id="warranty-vault-heading"
                        className="font-display text-[16.5px] font-semibold tracking-[-0.015em] text-[#16221B]"
                      >
                        Auto-Detected Warranty &amp; Return Vault
                      </h3>
                      <p className="text-[12px] text-[#68756A]">
                        Return windows and manufacturer warranty deadlines
                        extracted automatically
                      </p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-[11.5px] px-2 py-0.5 rounded-[6px] bg-[#FDFCF9] border border-[#D8D5CA] text-[#3F4F45] shrink-0">
                    {activeResult.warranties.length}{" "}
                    {activeResult.warranties.length === 1 ? "item" : "items"}
                  </span>
                </div>

                <div className="divide-y divide-[#D8D5CA]">
                  {activeResult.warranties.map((item) => {
                    const hasActiveReturnWindow = item.daysLeftReturn > 0;
                    return (
                      <div
                        key={item.id}
                        className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[14px] font-semibold text-[#16221B] truncate">
                            {item.productName}
                          </div>
                          <div className="text-[12px] text-[#3F4F45] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>{item.merchant}</span>
                            <span className="text-[#B8C0A8]">·</span>
                            <span className="font-mono tabular-nums">
                              Purchased {item.purchaseDate}
                            </span>
                            <span className="text-[#B8C0A8]">·</span>
                            <span className="font-mono tabular-nums">
                              Warranty till {item.warrantyUntil}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <span className="font-display tabular-nums text-[16px] font-semibold text-[#16221B]">
                            {formatINR(item.amountInr)}
                          </span>
                          {hasActiveReturnWindow ? (
                            <span className="font-mono tabular-nums text-[11.5px] font-medium px-2.5 py-1 rounded-[6px] bg-[#FAF3E6] text-[#9E5D14] border border-[#EAD4B0]">
                              {item.daysLeftReturn}{" "}
                              {item.daysLeftReturn === 1 ? "day" : "days"} left
                              to return
                            </span>
                          ) : (
                            <span className="font-mono tabular-nums text-[11.5px] font-medium px-2.5 py-1 rounded-[6px] bg-[#EBF2EA] text-[#3A5A40] border border-[#C5D7C2]">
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
            <section className="rounded-[14px] bg-[#E9E6DD] border border-[#D8D5CA] p-6 text-center space-y-2">
              <div className="mx-auto w-10 h-10 rounded-[10px] bg-[#FDFCF9] border border-[#D8D5CA] inline-flex items-center justify-center text-[#344E41]">
                <ScanLine className="h-4 w-4" strokeWidth={1.6} />
              </div>
              <h3 className="font-display text-[16px] font-semibold text-[#16221B]">
                Ready to run your first forensic X-Ray
              </h3>
              <p className="text-[12.5px] text-[#3F4F45] max-w-md mx-auto">
                Tap any one-click Indian demo pack above or upload a PDF bank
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
