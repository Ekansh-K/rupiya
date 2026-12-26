"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { monthlyLeakToSipValue } from "@/lib/finance";
import type {
  ConvenienceTaxBreakdown,
  CooldownItem,
  FamilyEntry,
  FirewallEvaluation,
  IndianLanguageCode,
  LeakStatus,
  MoneyLeak,
  UserFinancialProfile,
  WarrantyItem,
  XRayScanResult,
} from "@/types/chupkese";

const STORAGE_KEY = "rupiya_state_v1";
const LEGACY_STORAGE_KEY = "chupkese_state_v1";

interface PersistedState {
  language: IndianLanguageCode;
  leaks: MoneyLeak[];
  warranties: WarrantyItem[];
  convenienceTaxes: ConvenienceTaxBreakdown[];
  cooldowns: CooldownItem[];
  firewallHistory: FirewallEvaluation[];
  familyEntries: FamilyEntry[];
  profile: UserFinancialProfile;
  lastScanResult: XRayScanResult | null;
}

const INITIAL_PROFILE: UserFinancialProfile = {
  monthlyIncomeInr: 75000,
  monthlyWorkHours: 176,
  savingsGoalName: "Emergency Fund",
  savingsGoalTargetInr: 200000,
  savingsGoalCurrentInr: 68000,
};

const INITIAL_LEAKS: MoneyLeak[] = [
  {
    id: "leak-seed-fitpulse-autopay",
    title: "FitPulse Pro ₹1 Trial → ₹499/mo AutoPay Trap",
    merchant: "FitPulse Fitness India",
    category: "upi_autopay_trap",
    amountInr: 499,
    isRecurringMonthly: true,
    annualizedDrainInr: 5988,
    detectedDate: "2026-12-09",
    sourceDoc: "HDFC_Savings_Statement_NovDec2026.pdf",
    transactionRef: "UPI634377121102",
    summary:
      "A ₹1 verification mandate on 02-Nov silently converted into a ₹499/month UPI AutoPay debit on 09-Nov and 09-Dec without pre-debit confirmation.",
    evidenceSnippet:
      "02-Nov UPI/AUTOPAY/FITPULSE-TRIAL ₹1.00 → 09-Nov & 09-Dec FITPULSE-PRO-RENEW ₹499.00",
    indianRuleHint:
      "RBI e-Mandate Framework requires 24-hour pre-debit notification & 1-tap revocation via your UPI app or NPCI UPI Help.",
    prism: {
      isLeakProb: 0.96,
      overchargeOrTrapProb: 0.94,
      recoverabilityProb: 0.89,
      severityLabel: "critical",
      severityScore: 4,
      latencyMs: 142,
    },
    status: "open",
  },
  {
    id: "leak-seed-swiggy-zepto-tax",
    title: "Swiggy & Zepto Hidden Convenience-Fee Drain",
    merchant: "Swiggy Instamart / Zepto",
    category: "dark_pattern_fee",
    amountInr: 1420,
    isRecurringMonthly: true,
    annualizedDrainInr: 17040,
    detectedDate: "2026-12-24",
    sourceDoc: "Swiggy_Zepto_Checkout_Screenshots.png",
    transactionRef: "SWG-20261224-99412",
    summary:
      "Stacked rain surge, handling fees, platform fees, and pre-ticked charity tips add ~53% on top of item prices across 11 monthly orders.",
    evidenceSnippet:
      "Item Total ₹290 + Delivery ₹45 + Rain Surge ₹35 + Handling ₹28 + Platform ₹12 + Pre-Ticked Tip ₹20 + GST ₹14 = ₹444",
    indianRuleHint:
      "CCPA Dark Patterns Guidelines 2023 prohibit basket sneaking (pre-ticked tips) and drip pricing.",
    prism: {
      isLeakProb: 0.91,
      overchargeOrTrapProb: 0.88,
      recoverabilityProb: 0.72,
      severityLabel: "high",
      severityScore: 3,
      latencyMs: 128,
    },
    status: "open",
  },
  {
    id: "leak-seed-card-annual-fee",
    title: "Credit Card Annual Renewal Fee + GST",
    merchant: "ICICI Coral Credit Card (XX4410)",
    category: "credit_card_fee",
    amountInr: 1180,
    isRecurringMonthly: false,
    annualizedDrainInr: 1180,
    detectedDate: "2026-12-24",
    sourceDoc: "Forwarded_Bank_SMS_Alerts.txt",
    transactionRef: "CC-FEE-20261224",
    summary:
      "₹1,000 annual fee + ₹180 GST debited even though retention desks routinely waive this fee on request for active cardholders.",
    evidenceSnippet:
      "Annual Renewal Fee of Rs.1,000.00 + GST Rs.180.00 (Total Rs.1,180.00) debited on 24-Dec-2026",
    indianRuleHint:
      "RBI Master Direction on Credit Cards: banks must disclose fee waivers transparently and honor reversal requests or penalty-free closure.",
    prism: {
      isLeakProb: 0.89,
      overchargeOrTrapProb: 0.82,
      recoverabilityProb: 0.93,
      severityLabel: "high",
      severityScore: 3,
      latencyMs: 119,
    },
    status: "open",
  },
];

const INITIAL_WARRANTIES: WarrantyItem[] = [
  {
    id: "war-seed-sony-xm5",
    productName: "Sony WH-1000XM5 Wireless Headphones",
    merchant: "Amazon India",
    purchaseDate: "2026-12-22",
    amountInr: 24990,
    returnDeadline: "2026-12-29",
    warrantyUntil: "2027-12-22",
    daysLeftReturn: 3,
    sourceDoc: "HDFC_Savings_Statement_NovDec2026.pdf",
  },
  {
    id: "war-seed-philips-airfryer",
    productName: "Philips Daily Collection Air Fryer HD9200",
    merchant: "Flipkart",
    purchaseDate: "2026-11-14",
    amountInr: 8499,
    returnDeadline: "2026-11-21",
    warrantyUntil: "2028-11-14",
    daysLeftReturn: 0,
    sourceDoc: "Flipkart_Invoice_Nov2026.pdf",
  },
];

const INITIAL_CONVENIENCE_TAXES: ConvenienceTaxBreakdown[] = [
  {
    platform: "Swiggy Instamart (Late-Night Order)",
    itemSubtotalInr: 290,
    hiddenFeesInr: 154,
    convenienceTaxPercent: 53.1,
    feeItems: [
      { label: "Delivery Partner Fee", amountInr: 45, isDarkPattern: false },
      { label: "Rain Surge Fee", amountInr: 35, isDarkPattern: true },
      { label: "Handling & Packaging", amountInr: 28, isDarkPattern: true },
      { label: "Pre-Ticked Feeding India Tip", amountInr: 20, isDarkPattern: true },
      { label: "GST on Extra Fees", amountInr: 14, isDarkPattern: false },
      { label: "Platform Fee", amountInr: 12, isDarkPattern: true },
    ],
  },
];

const INITIAL_COOLDOWNS: CooldownItem[] = [
  {
    id: "cool-seed-nike-dunk",
    itemName: "Nike Dunk Low Retro Sneakers (Myntra Flash Sale)",
    priceInr: 8995,
    personaUsed: "indian_papa",
    regretProbability: 0.84,
    lockedAt: "2026-12-25T16:30:00.000Z",
    unlocksAt: "2026-12-27T16:30:00.000Z",
    status: "cooling",
  },
  {
    id: "cool-seed-zara-jacket",
    itemName: "Zara '50% Off' Winter Bomber Jacket",
    priceInr: 4200,
    personaUsed: "ruthless_ca",
    regretProbability: 0.88,
    lockedAt: "2026-12-20T18:00:00.000Z",
    unlocksAt: "2026-12-22T18:00:00.000Z",
    status: "rescued",
  },
];

const INITIAL_FAMILY_ENTRIES: FamilyEntry[] = [
  {
    id: "fam-seed-maa-pharmacy",
    memberName: "Sunita Devi",
    memberRole: "Mother (Maa)",
    spokenLanguage: "hi-IN",
    rawTranscript:
      "बेटा, आज मेडिकल स्टोर से पापा की बीपी की दवाई ली थी, कुल ₹1,850 का बिल बना। दुकान वाले ने बिना पूछे ₹450 का एक विटामिन पैक भी जोड़ दिया।",
    cleanedDictation:
      "मेडिकल स्टोर से पापा की बीपी की दवाई ली, कुल ₹1,850 का बिल बना जिसमें बिना पूछे ₹450 का विटामिन पैक जोड़ा गया।",
    englishSummary:
      "BP medicine purchase of ₹1,850 at local pharmacy; store added an unrequested ₹450 vitamin pack.",
    amountInr: 1850,
    category: "Healthcare & Pharmacy",
    flaggedAsLeak: true,
    leakNote:
      "Possible ₹450 unrequested upsell (vitamin pack) bundled into prescription bill — verify against doctor's Rx and ask for refund.",
    prismRiskProb: 0.86,
    createdAt: "2026-12-25T11:20:00.000Z",
  },
  {
    id: "fam-seed-aaji-kirana",
    memberName: "Kamala Aaji",
    memberRole: "Grandmother (Aaji)",
    spokenLanguage: "mr-IN",
    rawTranscript:
      "आज किराणा दुकानात ₹780 चे तेल, डाळ आणि तांदूळ घेतले आणि दूधवाल्याला आठवड्याचे ₹480 रोख दिले.",
    cleanedDictation:
      "किराणा दुकानात ₹780 चे तेल, डाळ व तांदूळ आणि दूधवाल्याला ₹480 रोख दिले (एकूण ₹1,260).",
    englishSummary:
      "Household essentials cash spend: ₹780 kirana groceries (oil, dal, rice) + ₹480 weekly milkman payment.",
    amountInr: 1260,
    category: "Groceries & Household",
    flaggedAsLeak: false,
    prismRiskProb: 0.12,
    createdAt: "2026-12-24T09:45:00.000Z",
  },
];

function createDefaultState(): PersistedState {
  return {
    language: "en-IN",
    leaks: INITIAL_LEAKS,
    warranties: INITIAL_WARRANTIES,
    convenienceTaxes: INITIAL_CONVENIENCE_TAXES,
    cooldowns: INITIAL_COOLDOWNS,
    firewallHistory: [],
    familyEntries: INITIAL_FAMILY_ENTRIES,
    profile: INITIAL_PROFILE,
    lastScanResult: null,
  };
}

interface ChupkeSeContextValue {
  language: IndianLanguageCode;
  setLanguage: (lang: IndianLanguageCode) => void;
  leaks: MoneyLeak[];
  addScanResult: (scan: XRayScanResult) => void;
  updateLeakStatus: (
    id: string,
    status: LeakStatus,
    recoveredAmountInr?: number
  ) => void;
  warranties: WarrantyItem[];
  convenienceTaxes: ConvenienceTaxBreakdown[];
  cooldowns: CooldownItem[];
  addCooldown: (
    item: Omit<CooldownItem, "id" | "lockedAt" | "unlocksAt" | "status">
  ) => CooldownItem;
  resolveCooldown: (id: string, resolution: "rescued" | "bought") => void;
  firewallHistory: FirewallEvaluation[];
  addFirewallEvaluation: (evalItem: FirewallEvaluation) => void;
  familyEntries: FamilyEntry[];
  addFamilyEntry: (entry: FamilyEntry) => void;
  profile: UserFinancialProfile;
  updateProfile: (patch: Partial<UserFinancialProfile>) => void;
  activeRecoveryLeak: MoneyLeak | null;
  openRecoveryDrawer: (leak: MoneyLeak) => void;
  closeRecoveryDrawer: () => void;
  lastScanResult: XRayScanResult | null;
  resetDemoData: () => void;
  totalMonthlyLeaksInr: number;
  totalOneTimeOpenInr: number;
  tenYearSipLostInr: number;
  totalMoneyRescuedInr: number;
  openLeaksCount: number;
}

const ChupkeSeContext = createContext<ChupkeSeContextValue | null>(null);

export function ChupkeSeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(createDefaultState);
  const [activeRecoveryLeak, setActiveRecoveryLeak] =
    useState<MoneyLeak | null>(null);
  const hasHydratedRef = useRef(false);

  // Hydrate from localStorage safely after mount without synchronous setState in effect
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw =
          window.localStorage.getItem(STORAGE_KEY) ??
          window.localStorage.getItem(LEGACY_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedState>;
          const defaults = createDefaultState();
          setState({
            language: parsed.language ?? defaults.language,
            leaks: Array.isArray(parsed.leaks) ? parsed.leaks : defaults.leaks,
            warranties: Array.isArray(parsed.warranties)
              ? parsed.warranties
              : defaults.warranties,
            convenienceTaxes: Array.isArray(parsed.convenienceTaxes)
              ? parsed.convenienceTaxes
              : defaults.convenienceTaxes,
            cooldowns: Array.isArray(parsed.cooldowns)
              ? parsed.cooldowns
              : defaults.cooldowns,
            firewallHistory: Array.isArray(parsed.firewallHistory)
              ? parsed.firewallHistory
              : defaults.firewallHistory,
            familyEntries: Array.isArray(parsed.familyEntries)
              ? parsed.familyEntries
              : defaults.familyEntries,
            profile: parsed.profile
              ? { ...defaults.profile, ...parsed.profile }
              : defaults.profile,
            lastScanResult: parsed.lastScanResult ?? null,
          });
        }
      } catch {
        // Ignore corrupt localStorage and keep clean seeded state
      } finally {
        hasHydratedRef.current = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist to localStorage after initial hydration
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const setLanguage = useCallback((language: IndianLanguageCode) => {
    setState((prev) => ({ ...prev, language }));
  }, []);

  const addScanResult = useCallback((scan: XRayScanResult) => {
    setState((prev) => {
      const existingLeakIds = new Set(prev.leaks.map((l) => l.id));
      const freshLeaks = scan.leaks.filter((l) => !existingLeakIds.has(l.id));

      const existingWarrantyIds = new Set(prev.warranties.map((w) => w.id));
      const freshWarranties = scan.warranties.filter(
        (w) => !existingWarrantyIds.has(w.id)
      );

      const nextConvenienceTaxes = scan.convenienceTax
        ? [
            scan.convenienceTax,
            ...prev.convenienceTaxes.filter(
              (c) =>
                !(
                  c.platform === scan.convenienceTax?.platform &&
                  c.itemSubtotalInr === scan.convenienceTax?.itemSubtotalInr
                )
            ),
          ]
        : prev.convenienceTaxes;

      return {
        ...prev,
        leaks: [...freshLeaks, ...prev.leaks],
        warranties: [...freshWarranties, ...prev.warranties],
        convenienceTaxes: nextConvenienceTaxes,
        lastScanResult: scan,
      };
    });
  }, []);

  const updateLeakStatus = useCallback(
    (id: string, status: LeakStatus, recoveredAmountInr?: number) => {
      setState((prev) => ({
        ...prev,
        leaks: prev.leaks.map((leak) => {
          if (leak.id !== id) return leak;
          return {
            ...leak,
            status,
            recoveredAmountInr:
              status === "recovered"
                ? (recoveredAmountInr ?? leak.recoveredAmountInr ?? leak.amountInr)
                : recoveredAmountInr ?? leak.recoveredAmountInr,
          };
        }),
      }));

      setActiveRecoveryLeak((curr) => {
        if (!curr || curr.id !== id) return curr;
        return {
          ...curr,
          status,
          recoveredAmountInr:
            status === "recovered"
              ? (recoveredAmountInr ?? curr.recoveredAmountInr ?? curr.amountInr)
              : recoveredAmountInr ?? curr.recoveredAmountInr,
        };
      });
    },
    []
  );

  const addCooldown = useCallback(
    (
      item: Omit<CooldownItem, "id" | "lockedAt" | "unlocksAt" | "status">
    ): CooldownItem => {
      const nowMs = Date.now();
      const newItem: CooldownItem = {
        ...item,
        id: `cool-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
        lockedAt: new Date(nowMs).toISOString(),
        unlocksAt: new Date(nowMs + 48 * 60 * 60 * 1000).toISOString(),
        status: "cooling",
      };
      setState((prev) => ({
        ...prev,
        cooldowns: [newItem, ...prev.cooldowns],
      }));
      return newItem;
    },
    []
  );

  const resolveCooldown = useCallback(
    (id: string, resolution: "rescued" | "bought") => {
      setState((prev) => ({
        ...prev,
        cooldowns: prev.cooldowns.map((item) =>
          item.id === id ? { ...item, status: resolution } : item
        ),
      }));
    },
    []
  );

  const addFirewallEvaluation = useCallback((evalItem: FirewallEvaluation) => {
    setState((prev) => ({
      ...prev,
      firewallHistory: [evalItem, ...prev.firewallHistory].slice(0, 20),
    }));
  }, []);

  const addFamilyEntry = useCallback((entry: FamilyEntry) => {
    setState((prev) => ({
      ...prev,
      familyEntries: [entry, ...prev.familyEntries],
    }));
  }, []);

  const updateProfile = useCallback((patch: Partial<UserFinancialProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  }, []);

  const openRecoveryDrawer = useCallback((leak: MoneyLeak) => {
    setActiveRecoveryLeak(leak);
  }, []);

  const closeRecoveryDrawer = useCallback(() => {
    setActiveRecoveryLeak(null);
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createDefaultState();
    setState(fresh);
    setActiveRecoveryLeak(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const computed = useMemo(() => {
    let totalMonthlyLeaksInr = 0;
    let totalOneTimeOpenInr = 0;
    let recoveredFromLeaksInr = 0;
    let openLeaksCount = 0;

    for (const leak of state.leaks) {
      const isActive = leak.status === "open" || leak.status === "disputed";
      if (isActive) {
        openLeaksCount += 1;
        if (leak.isRecurringMonthly) {
          totalMonthlyLeaksInr += leak.amountInr;
        } else {
          totalOneTimeOpenInr += leak.amountInr;
          if (leak.category === "dark_pattern_fee") {
            totalMonthlyLeaksInr += Math.round(
              (leak.annualizedDrainInr || leak.amountInr) / 12
            );
          }
        }
      } else if (leak.status === "recovered") {
        recoveredFromLeaksInr += leak.recoveredAmountInr ?? leak.amountInr;
      }
    }

    const rescuedFromCooldownsInr = state.cooldowns.reduce(
      (sum, item) => (item.status === "rescued" ? sum + item.priceInr : sum),
      0
    );

    return {
      totalMonthlyLeaksInr,
      totalOneTimeOpenInr,
      tenYearSipLostInr: monthlyLeakToSipValue(totalMonthlyLeaksInr),
      totalMoneyRescuedInr: recoveredFromLeaksInr + rescuedFromCooldownsInr,
      openLeaksCount,
    };
  }, [state.leaks, state.cooldowns]);

  const value = useMemo<ChupkeSeContextValue>(
    () => ({
      language: state.language,
      setLanguage,
      leaks: state.leaks,
      addScanResult,
      updateLeakStatus,
      warranties: state.warranties,
      convenienceTaxes: state.convenienceTaxes,
      cooldowns: state.cooldowns,
      addCooldown,
      resolveCooldown,
      firewallHistory: state.firewallHistory,
      addFirewallEvaluation,
      familyEntries: state.familyEntries,
      addFamilyEntry,
      profile: state.profile,
      updateProfile,
      activeRecoveryLeak,
      openRecoveryDrawer,
      closeRecoveryDrawer,
      lastScanResult: state.lastScanResult,
      resetDemoData,
      ...computed,
    }),
    [
      state,
      setLanguage,
      addScanResult,
      updateLeakStatus,
      addCooldown,
      resolveCooldown,
      addFirewallEvaluation,
      addFamilyEntry,
      updateProfile,
      activeRecoveryLeak,
      openRecoveryDrawer,
      closeRecoveryDrawer,
      resetDemoData,
      computed,
    ]
  );

  return (
    <ChupkeSeContext.Provider value={value}>
      {children}
    </ChupkeSeContext.Provider>
  );
}

export function useChupkeSe(): ChupkeSeContextValue {
  const ctx = useContext(ChupkeSeContext);
  if (!ctx) {
    throw new Error("useChupkeSe must be used inside a ChupkeSeProvider");
  }
  return ctx;
}
