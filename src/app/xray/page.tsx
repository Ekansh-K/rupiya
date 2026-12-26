"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  FileCheck2,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Upload,
  Landmark,
  Stethoscope,
  ReceiptText,
  MessageSquareText,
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
  ConvenienceTaxBreakdown,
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

interface VisualSamplePack {
  id: string;
  label: string;
  imagePath: string;
  fileName: string;
  sourceLabel: string;
  docTypeHint: XRayScanResult["docType"];
}

const VISUAL_PHOTO_SAMPLES: VisualSamplePack[] = [
  {
    id: "swiggy-photo-sample",
    label: "Swiggy photo",
    imagePath: "/samples/swiggy-checkout-sample.png",
    fileName: "swiggy-checkout-sample.png",
    sourceLabel: "Swiggy Checkout Photo",
    docTypeHint: "quick_commerce",
  },
  {
    id: "clinic-photo-sample",
    label: "Clinic photo",
    imagePath: "/samples/clinic-bill-sample.png",
    fileName: "clinic-bill-sample.png",
    sourceLabel: "Apex Clinic Bill Photo",
    docTypeHint: "hospital_bill",
  },
];

const SAMPLE_TYPES: Record<string, { title: string; icon: typeof Landmark }> = {
  "hdfc-upi-statement": { title: "HDFC statement", icon: Landmark },
  "zepto-swiggy-checkout": { title: "Swiggy bill", icon: ReceiptText },
  "hospital-restaurant-bill": { title: "Clinic bill", icon: Stethoscope },
  "upi-sms-alerts": { title: "UPI SMS", icon: MessageSquareText },
};

const SPRING_PILL = { type: "spring" as const, stiffness: 460, damping: 34 };
const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

function getCategoryPillClasses(category: LeakCategory): string {
  const tone = LEAK_CATEGORY_META[category].tone;
  if (tone === "danger") {
    return "bg-[var(--danger-bg)] text-[var(--danger)] border-[var(--danger-border)]";
  }
  if (tone === "warn") {
    return "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn-border)]";
  }
  return "bg-[var(--prism-bg)] text-[var(--prism)] border-[var(--prism-border)]";
}

function getStatusPillClasses(status: LeakStatus): string | null {
  if (status === "recovered") {
    return "bg-[var(--safe-bg)] text-[var(--safe)] border-[var(--safe-border)]";
  }
  if (status === "disputed") {
    return "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn-border)]";
  }
  if (status === "dismissed") {
    return "bg-[var(--bg-well)] text-[var(--ink-muted)] border-[var(--border-hairline)]";
  }
  return null;
}

function CheckoutReview({ bill }: { bill: ConvenienceTaxBreakdown }) {
  const [excluded, setExcluded] = useState<number[]>([]);
  const total = bill.itemSubtotalInr + bill.hiddenFeesInr;
  const difference = excluded.reduce((sum, index) => sum + bill.feeItems[index].amountInr, 0);

  return (
    <section className="editorial-card receipt">
      <div className="forest-dark-card">
        <h2 className="font-display">{formatINR(bill.hiddenFeesInr)} in extras</h2>
        <p>{bill.convenienceTaxPercent.toFixed(1)}% above the {formatINR(bill.itemSubtotalInr)} item total</p>
      </div>
      {bill.feeItems.length > 0 && (
        <fieldset>
          <legend>Uncheck a fee to preview the difference.</legend>
          {bill.feeItems.map((fee, index) => (
            <label key={index}>
              <input type="checkbox" checked={!excluded.includes(index)}
                onChange={event => setExcluded(event.target.checked
                  ? excluded.filter(i => i !== index) : [...excluded, index])} />
              <span>{fee.label}</span>
              <strong>{formatINR(fee.amountInr)}</strong>
            </label>
          ))}
        </fieldset>
      )}
      <div className="receipt-total"><span>Checkout total</span><strong>{formatINR(total)}</strong></div>
      <div aria-live="polite">
        {excluded.length > 0 && <div className="receipt-total preview-total">
          <span>Preview only</span><strong>{formatINR(total - difference)}</strong>
        </div>}
      </div>
    </section>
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
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewLabel, setPreviewLabel] = useState("");
  const [previewScanId, setPreviewScanId] = useState<string | null>(null);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);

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
  const sampleFetchAbortRef = useRef<AbortController | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const activeResult = localResult ?? lastScanResult;

  const setPreviewFromFile = useCallback((file: File | null, label?: string) => {
    if (previewUrlRef.current?.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = null;
    setPreviewScanId(null);
    setIsPreviewExpanded(false);

    if (
      file &&
      (file.type.startsWith("image/") ||
        /\.(png|jpe?g|webp)$/i.test(file.name))
    ) {
      const objectUrl = URL.createObjectURL(file);
      previewUrlRef.current = objectUrl;
      setPreviewImageUrl(objectUrl);
      setPreviewLabel(label || file.name);
    } else {
      setPreviewImageUrl(null);
      setPreviewLabel("");
    }
  }, []);

  const clearPreview = useCallback(() => {
    setPreviewFromFile(null);
  }, [setPreviewFromFile]);

  const storeLeakById = useMemo(() => {
    const map = new Map<string, MoneyLeak>();
    for (const item of storeLeaks) {
      map.set(item.id, item);
    }
    return map;
  }, [storeLeaks]);

  useEffect(() => {
    return () => {
      sampleFetchAbortRef.current?.abort();
      abortControllerRef.current?.abort();
      if (previewUrlRef.current?.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isPreviewExpanded) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsPreviewExpanded(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPreviewExpanded]);

  const executeScan = useCallback(
    async (payload: LastRequestPayload) => {
      sampleFetchAbortRef.current?.abort();
      sampleFetchAbortRef.current = null;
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

        if (controller.signal.aborted) {
          return;
        }

        if (!response.ok) {
          throw new Error(
            data.error || `Scan failed (${response.status}). Please retry.`
          );
        }

        setLocalResult(data);
        setPreviewScanId(
          payload.mode === "file" && previewUrlRef.current ? data.scanId : null
        );
        addScanResult(data);

        window.setTimeout(() => {
          resultsSectionRef.current?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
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
    clearPreview();
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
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

  const handleRunVisualSample = async (sample: VisualSamplePack) => {
    if (isScanning) return;
    sampleFetchAbortRef.current?.abort();
    const fetchController = new AbortController();
    sampleFetchAbortRef.current = fetchController;

    setActiveDemoId(sample.id);
    setActiveTab("upload");
    setSourceLabel(sample.sourceLabel);
    setScanError(null);
    setIsScanning(true);

    try {
      const response = await fetch(sample.imagePath, {
        signal: fetchController.signal,
      });
      if (!response.ok) {
        throw new Error(`Could not load ${sample.label}.`);
      }
      const blob = await response.blob();
      if (fetchController.signal.aborted) {
        return;
      }

      const file = new File([blob], sample.fileName, { type: "image/png" });
      if (sampleFetchAbortRef.current === fetchController) {
        sampleFetchAbortRef.current = null;
      }

      setSelectedFile(file);
      setPreviewFromFile(file, sample.sourceLabel);

      await executeScan({
        mode: "file",
        file,
        sourceLabel: sample.sourceLabel,
        docTypeHint: sample.docTypeHint,
        packId: sample.id,
      });
    } catch (err) {
      if (
        (err instanceof DOMException && err.name === "AbortError") ||
        fetchController.signal.aborted
      ) {
        return;
      }
      if (sampleFetchAbortRef.current === fetchController) {
        sampleFetchAbortRef.current = null;
        setIsScanning(false);
      }
      setScanError(
        err instanceof Error ? err.message : "Could not load sample photo."
      );
    }
  };

  const handleFileSelect = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setSourceLabel(file.name);
    setActiveDemoId(null);
    setScanError(null);
    setPreviewFromFile(file, file.name);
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
    clearPreview();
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

  const workbenchTabs: { id: WorkbenchTab; label: string }[] = [
    { id: "upload", label: "Upload" },
    { id: "paste", label: "Paste" },
  ];

  return (
    <AppShell title="Scan a bill">
      <div className="space-y-5">
        <div className="scan-layout">
          <section className="editorial-card scan-panel space-y-4">
            <div
              role="tablist"
              aria-label="Input mode"
              className="inline-grid grid-cols-2 p-0.5 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-hairline)]"
            >
              {workbenchTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative min-h-[36px] px-4 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer ${
                      isActive
                        ? "text-[var(--ink-primary)] font-semibold"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="xray-mode-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-[8px] bg-[var(--bg-surface-elevated)] shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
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
                  className={`dropzone rounded-[12px] border border-dashed px-4 py-6 text-center transition-colors cursor-pointer ${
                    isDragging
                      ? "dragging border-[var(--border-strong)] bg-[var(--safe-bg)]/60"
                      : "border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 hover:border-[var(--ink-secondary)]"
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
                  <div className="mx-auto w-9 h-9 rounded-[9px] bg-[var(--bg-surface-elevated)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--ink-secondary)]">
                    <Upload className="h-6 w-6" strokeWidth={1.7} />
                  </div>
                  <p className="mt-2.5 text-[13.5px] font-medium text-[var(--ink-primary)]">
                    Choose a file or drop it here
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  {selectedFile ? (
                    <div className="inline-flex items-center gap-2.5 rounded-[10px] bg-[var(--bg-well)] border border-[var(--border-hairline)] px-2.5 py-1.5 min-w-0">
                      {previewImageUrl ? (
                        <button
                          type="button"
                          onClick={() => setIsPreviewExpanded(true)}
                          aria-label="Inspect uploaded bill photo"
                          className="relative h-9 w-9 rounded-lg overflow-hidden border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] shrink-0 cursor-pointer"
                        >
                          <Image
                            src={previewImageUrl}
                            alt={previewLabel || selectedFile.name}
                            fill
                            unoptimized
                            className="object-cover"
                          />
                        </button>
                      ) : (
                        <FileCheck2
                          className="h-4 w-4 text-[var(--safe)] shrink-0"
                          strokeWidth={1.7}
                        />
                      )}
                      <span className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                        {selectedFile.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          clearPreview();
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        aria-label="Remove file"
                        className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[12px] text-[var(--ink-muted)]">
                      PDF, PNG, JPG, WebP or TXT
                    </span>
                  )}

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={!selectedFile || isScanning}
                    onClick={handleUploadSubmit}
                    className="w-full sm:w-auto min-h-[42px] sm:min-h-[38px] px-5 rounded-[9px] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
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
                  </motion.button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <textarea
                  aria-label="Statement, bill or SMS"
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    if (activeDemoId) setActiveDemoId(null);
                  }}
                  rows={5}
                  placeholder="Paste bank statement lines, bill breakdown, or UPI SMS..."
                  className="w-full rounded-[10px] bg-[var(--bg-canvas)]/70 border border-[var(--border-hairline)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface-elevated)] p-3 text-[13px] leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none resize-y"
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
                      className="text-[12.5px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      Clear
                    </button>
                  ) : (
                    <span />
                  )}

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={!rawText.trim() || isScanning}
                    onClick={handlePasteSubmit}
                    className="min-h-[42px] sm:min-h-[38px] px-5 rounded-[9px] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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
                  </motion.button>
                </div>
              </div>
            )}

            {/* Compact Loading Strip */}
            <AnimatePresence>
              {isScanning && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  aria-live="polite"
                  className="rounded-[10px] bg-[var(--prism-bg)] border border-[var(--prism-border)] px-3.5 py-2.5 flex items-center gap-2.5 text-[13px] font-medium text-[var(--prism)]"
                >
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" strokeWidth={2} />
                  <span>Scanning...</span>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          <section aria-label="Sample documents" className="editorial-card samples">
            <h2 className="section-title">Try a sample</h2>
            <div className="sample-list">
              {DEMO_XRAY_PACKS.map((pack) => {
                const sample = SAMPLE_TYPES[pack.id];
                const Icon = sample?.icon ?? ReceiptText;
                const isActive = activeDemoId === pack.id;
                const isRunning = isScanning && isActive;
                return (
                  <motion.button
                    key={pack.id}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={isScanning}
                    onClick={() => handleRunDemoPack(pack)}
                    className={`min-h-[38px] px-3.5 rounded-full text-[13px] font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                      isActive
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                        : "bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    {isRunning ? <Loader2 size={20} className="animate-spin" /> : <Icon size={20} />}
                    <span>{sample?.title ?? pack.title}</span>
                  </motion.button>
                );
              })}
              {VISUAL_PHOTO_SAMPLES.map((sample) => {
                const isActive = activeDemoId === sample.id;
                const isRunning = isScanning && isActive;
                return (
                  <motion.button
                    key={sample.id}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    disabled={isScanning}
                    onClick={() => void handleRunVisualSample(sample)}
                    className={`min-h-[38px] px-3.5 rounded-full text-[13px] font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                      isActive
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                        : "bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                    ) : (
                      <ImageIcon size={20} />
                    )}
                    <span>{sample.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </section>

        </div>

        {/* Error Banner */}
        <AnimatePresence>
          {scanError && !isScanning && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              role="alert"
              className="rounded-[12px] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-[13px] text-[var(--danger)] min-w-0">
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                <span className="break-words">{scanError}</span>
              </div>
              {lastRequest && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={handleRetry}
                  className="min-h-[34px] px-3 rounded-[8px] bg-[var(--bg-surface-elevated)] border border-[var(--danger-border)] hover:border-[var(--danger)] text-[var(--danger)] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>Retry</span>
                </motion.button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3. Results */}
        <AnimatePresence mode="wait">
          {activeResult && (
            <motion.div
              key={activeResult.scanId}
              ref={resultsSectionRef}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              className="space-y-5"
            >
              {/* Compact 3-Number Strip */}
              <section className="editorial-card overflow-hidden">
                <div className="scan-metrics">
                  <div>
                    <div>Monthly charges</div>
                    <div>{formatINR(activeResult.totalMonthlyLeakInr)}</div>
                  </div>
                  <div>
                    <div>One-time charges</div>
                    <div>{formatINR(activeResult.totalOneTimeRecoverableInr)}</div>
                  </div>
                  <div>
                    <div>10-year SIP estimate</div>
                    <div>{formatINRCompact(activeResult.tenYearSipLostInr)}</div>
                  </div>
                </div>

                <div className="px-4 sm:px-5 py-2 border-t border-[var(--border-hairline)] bg-[var(--bg-well)]/60 flex items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)]">
                  <span className="truncate">{activeResult.sourceLabel}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {activeResult.productsUsed.includes("Document AI") && (
                      <span className="text-[var(--safe)] font-medium">
                        Document AI
                      </span>
                    )}
                    {!activeResult.productsUsed.includes("Document AI") &&
                      activeResult.productsUsed.includes("Token Factory") && (
                        <span className="text-[var(--safe)] font-medium">
                          Token Factory
                        </span>
                      )}
                    {activeResult.prismLatencyMs > 0 && (
                      <span className="tabular-nums text-[var(--prism)]">
                        Prism · {activeResult.prismLatencyMs}ms
                      </span>
                    )}
                  </div>
                </div>

                {previewImageUrl && previewScanId === activeResult.scanId && (
                  <div className="px-4 sm:px-5 py-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3 bg-[var(--bg-surface-elevated)]/60">
                    <button
                      type="button"
                      onClick={() => setIsPreviewExpanded(true)}
                      className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                    >
                      <div className="relative h-14 w-12 rounded-xl overflow-hidden border border-[var(--border-strong)] bg-[var(--bg-well)] shrink-0">
                        <Image
                          src={previewImageUrl}
                          alt={previewLabel || activeResult.sourceLabel}
                          fill
                          unoptimized
                          className="object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-[var(--ink-primary)] truncate">
                          {previewLabel || activeResult.sourceLabel}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-[var(--ink-muted)] inline-flex items-center gap-1">
                          <Maximize2 className="h-3 w-3" strokeWidth={1.7} />
                          <span>Expand photo</span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={clearPreview}
                      aria-label="Dismiss photo preview"
                      className="h-8 w-8 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>
                  </div>
                )}
              </section>

              {activeResult.convenienceTax && (
                <CheckoutReview key={activeResult.scanId} bill={activeResult.convenienceTax} />
              )}

              {/* Leaks List */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="section-title">
                    Leaks
                  </h2>
                  <span className="text-[12px] tabular-nums text-[var(--ink-muted)]">
                    {activeResult.leaks.length}
                  </span>
                </div>

                {activeResult.leaks.length === 0 ? (
                  <div className="editorial-card p-6 text-center flex flex-col items-center gap-2">
                    <ShieldCheck
                      className="h-5 w-5 text-[var(--safe)]"
                      strokeWidth={1.7}
                    />
                    <p className="text-[13.5px] font-medium text-[var(--ink-primary)]">
                      No leaks found
                    </p>
                  </div>
                ) : (
                  <ul className="editorial-card divide-y divide-[var(--border-hairline)]">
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
                          className="scan-finding"
                        >
                          {/* Line 1: Merchant + Category Pill + Amount */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center flex-wrap gap-2 min-w-0">
                              <span className="text-[15px] font-semibold text-[var(--ink-primary)]">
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
                                isRecovered
                                  ? "text-[var(--safe)]"
                                  : "text-[var(--danger)]"
                              }`}
                            >
                              {formatINR(liveLeak.amountInr)}
                              {liveLeak.isRecurringMonthly ? "/mo" : ""}
                            </span>
                          </div>

                          <div className="mt-3 space-y-3">
                            <p className="text-[14px] leading-relaxed text-[var(--ink-muted)]">
                              {liveLeak.summary}
                            </p>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className="text-[11.5px] tabular-nums font-medium text-[var(--prism)]">
                                Estimated leak risk {confidencePct}%
                              </span>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.96 }}
                                onClick={() => openRecoveryDrawer(liveLeak)}
                                className="min-h-[32px] px-3 rounded-[8px] bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-ink)] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <span>Review</span>
                                <ArrowRight
                                  className="h-3.5 w-3.5"
                                  strokeWidth={1.7}
                                />
                              </motion.button>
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
                  <h2 className="section-title">
                    Returns
                  </h2>
                  <ul className="editorial-card divide-y divide-[var(--border-hairline)]">
                    {activeResult.warranties.map((item) => (
                      <li
                        key={item.id}
                        className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
                      >
                        <span className="text-[14px] font-medium text-[var(--ink-primary)]">
                          {item.productName}
                        </span>
                        <span
                          className={`text-[12px] tabular-nums font-medium px-2 py-0.5 rounded-[6px] border shrink-0 ${
                            item.daysLeftReturn > 0
                              ? "bg-[var(--warn-bg)] text-[var(--warn)] border-[var(--warn-border)]"
                              : "bg-[var(--safe-bg)] text-[var(--safe)] border-[var(--safe-border)]"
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
            </motion.div>
          )}
        </AnimatePresence>

        {/* Fullscreen Bill Photo Lightbox */}
        <AnimatePresence>
          {isPreviewExpanded && previewImageUrl && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setIsPreviewExpanded(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Bill photo preview"
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs p-4 sm:p-6 flex items-center justify-center"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-lg rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] overflow-hidden shadow-xl"
              >
                <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
                  <span className="text-[13px] font-semibold text-[var(--ink-primary)] truncate">
                    {previewLabel || "Bill Photo"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsPreviewExpanded(false)}
                    aria-label="Close preview"
                    className="h-8 w-8 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="h-4 w-4" strokeWidth={1.8} />
                  </button>
                </div>
                <div className="relative w-full h-[70vh] max-h-[600px] bg-[var(--bg-well)]">
                  <Image
                    src={previewImageUrl}
                    alt={previewLabel || "Scanned bill photo"}
                    fill
                    unoptimized
                    className="object-contain p-2"
                  />
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  );
}
