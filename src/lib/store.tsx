"use client";

import { MotionConfig } from "motion/react";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { hasSupportedAmount } from "@/lib/scan-evidence";
import { monthlyLeakToSipValue } from "@/lib/finance";
import type {
  ActivityTransaction,
  ConvenienceTaxBreakdown,
  CooldownItem,
  FamilyEntry,
  FirewallEvaluation,
  IndianLanguageCode,
  IngestedSmsEvent,
  LeakStatus,
  MoneyLeak,
  UserFinancialProfile,
  WarrantyItem,
  XRayScanResult,
} from "@/types/chupkese";

export type DevProfileId = "demo" | "fresh";

const IS_DEV = process.env.NODE_ENV === "development";
const ANDROID = process.env.NEXT_PUBLIC_RUPIYA_ANDROID === "1";
const STORAGE_KEY = "rupiya_state_v1";
const FRESH_STORAGE_KEY = "rupiya_state_v1_fresh";
const DEV_PROFILE_KEY = "rupiya_dev_profile";
const LEGACY_STORAGE_KEY = "chupkese_state_v1";

function getStorageKeyForProfile(profileId: DevProfileId): string {
  return profileId === "fresh" ? FRESH_STORAGE_KEY : STORAGE_KEY;
}

export interface PersistedState {
  language: IndianLanguageCode;
  leaks: MoneyLeak[];
  transactions: ActivityTransaction[];
  warranties: WarrantyItem[];
  convenienceTaxes: ConvenienceTaxBreakdown[];
  cooldowns: CooldownItem[];
  firewallHistory: FirewallEvaluation[];
  familyEntries: FamilyEntry[];
  profile: UserFinancialProfile;
  lastScanResult: XRayScanResult | null;
  onboardingDismissed: boolean;
}

const INITIAL_TRANSACTIONS: ActivityTransaction[] = [
  {
    id: "txn_seed_01",
    merchant: "FitPulse Pro",
    amountInr: 499,
    date: "2026-12-09",
    paymentRail: "UPI AutoPay",
    category: "Subscription",
    isLeak: true,
    leakId: "leak-seed-fitpulse-autopay",
    source: "HDFC Statement",
    note: "Auto-renewed after ₹1 trial",
  },
  {
    id: "txn_seed_02",
    merchant: "Namma Metro SmartCard",
    amountInr: 300,
    date: "2026-12-23",
    paymentRail: "UPI",
    category: "Commute",
    isLeak: false,
    source: "UPI SMS",
    note: "Routine transit top-up",
  },
  {
    id: "txn_seed_03",
    merchant: "Swiggy Instamart",
    amountInr: 444,
    date: "2026-12-22",
    paymentRail: "UPI",
    category: "Food Delivery",
    isLeak: true,
    leakId: "leak-seed-swiggy-zepto-tax",
    source: "Checkout X-Ray",
    note: "Includes ₹154 extra fees",
  },
  {
    id: "txn_seed_04",
    merchant: "BESCOM Electricity",
    amountInr: 2140,
    date: "2026-12-19",
    paymentRail: "UPI",
    category: "Utilities",
    isLeak: false,
    source: "HDFC Statement",
    note: "Monthly electricity bill",
  },
  {
    id: "txn_seed_05",
    merchant: "ICICI Coral Credit Card (XX4410)",
    amountInr: 1180,
    date: "2026-12-24",
    paymentRail: "Card",
    category: "Card Fee",
    isLeak: true,
    leakId: "leak-seed-card-annual-fee",
    source: "Card Statement",
    note: "Annual fee + GST",
  },
  {
    id: "txn_seed_06",
    merchant: "FreshMart Kirana",
    amountInr: 685,
    date: "2026-12-14",
    paymentRail: "UPI",
    category: "Groceries",
    isLeak: false,
    source: "UPI SMS",
    note: "Vegetables & staples",
  },
];

const INITIAL_PROFILE: UserFinancialProfile = {
  monthlyIncomeInr: 75000,
  monthlyWorkHours: 176,
  savingsGoalName: "Emergency Fund",
  savingsGoalTargetInr: 200000,
  savingsGoalCurrentInr: 68000,
  discussionStyle: "firm_disapproval",
  rebuttalStyle: "challenge_excuses",
  preferredPersona: "indian_papa",
  personaManuallyOverridden: false,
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
      {
        label: "Pre-Ticked Feeding India Tip",
        amountInr: 20,
        isDarkPattern: true,
      },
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
    transactions: INITIAL_TRANSACTIONS,
    warranties: INITIAL_WARRANTIES,
    convenienceTaxes: INITIAL_CONVENIENCE_TAXES,
    cooldowns: INITIAL_COOLDOWNS,
    firewallHistory: [],
    familyEntries: INITIAL_FAMILY_ENTRIES,
    profile: INITIAL_PROFILE,
    lastScanResult: null,
    onboardingDismissed: true,
  };
}

function createFreshUserState(): PersistedState {
  return {
    language: "en-IN",
    leaks: [],
    transactions: [],
    warranties: [],
    convenienceTaxes: [],
    cooldowns: [],
    firewallHistory: [],
    familyEntries: [],
    profile: {
      monthlyIncomeInr: 60000,
      monthlyWorkHours: 176,
      savingsGoalName: "Emergency Fund",
      savingsGoalTargetInr: 100000,
      savingsGoalCurrentInr: 0,
      discussionStyle: "firm_disapproval",
      rebuttalStyle: "challenge_excuses",
      preferredPersona: "indian_papa",
      personaManuallyOverridden: false,
    },
    lastScanResult: null,
    onboardingDismissed: false,
  };
}

function parsePersistedState(
  raw: string | null,
  fallbackFactory: () => PersistedState,
): PersistedState {
  const defaults = fallbackFactory();
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      language: parsed.language ?? defaults.language,
      leaks: Array.isArray(parsed.leaks) ? parsed.leaks : defaults.leaks,
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : defaults.transactions,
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
      onboardingDismissed:
        typeof parsed.onboardingDismissed === "boolean"
          ? parsed.onboardingDismissed
          : defaults.onboardingDismissed,
    };
  } catch {
    return defaults;
  }
}

export function saveWidgetEntry(entry:FamilyEntry){
 const raw=localStorage.getItem(FRESH_STORAGE_KEY);
 const state:PersistedState=raw?JSON.parse(raw):createFreshUserState();
 if(!state.familyEntries.some(e=>e.id===entry.id))state.familyEntries.unshift(entry);
 if(entry.memberName!=="Self")state.profile.familyMode=true;
 localStorage.setItem(FRESH_STORAGE_KEY,JSON.stringify(state));
}

interface ChupkeSeContextValue {
  voiceDraft: FamilyEntry | null;
  setVoiceDraft: (draft:FamilyEntry|null)=>void;
  editRecords: (change: (state: PersistedState) => PersistedState) => void;
  backup: () => string;
  restore: (raw: string | null) => void;
  activeProfileId: DevProfileId;
  switchDevProfile: (profileId: DevProfileId) => void;
  resetFreshProfile: () => void;
  language: IndianLanguageCode;
  setLanguage: (lang: IndianLanguageCode) => void;
  leaks: MoneyLeak[];
  transactions: ActivityTransaction[];
  onboardingDismissed: boolean;
  onboardingForced: boolean;
  completeOnboarding: (patch?: Partial<UserFinancialProfile>) => void;
  reopenOnboarding: () => void;
  liveSmsBanner: IngestedSmsEvent | null;
  ingestLiveSmsEvent: (event: IngestedSmsEvent) => void;
  dismissLiveSmsBanner: () => void;
  addScanResult: (scan: XRayScanResult) => void;
  updateLeakStatus: (
    id: string,
    status: LeakStatus,
    recoveredAmountInr?: number,
  ) => void;
  warranties: WarrantyItem[];
  convenienceTaxes: ConvenienceTaxBreakdown[];
  cooldowns: CooldownItem[];
  addCooldown: (
    item: Omit<CooldownItem, "id" | "lockedAt" | "unlocksAt" | "status">,
  ) => CooldownItem;
  resolveCooldown: (id: string, resolution: "rescued" | "bought") => void;
  firewallHistory: FirewallEvaluation[];
  addFirewallEvaluation: (evalItem: FirewallEvaluation) => void;
  familyEntries: FamilyEntry[];
  addFamilyEntry: (entry: FamilyEntry) => void;
  removeFamilyEntry: (id: string) => void;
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
  recoveredFromLeaksInr: number;
  rescuedFromCooldownsInr: number;
  totalMoneyRescuedInr: number;
  openLeaksCount: number;
}

const ChupkeSeContext = createContext<ChupkeSeContextValue | null>(null);

export function ChupkeSeProvider({ children }: { children: React.ReactNode }) {
  const [activeProfileId, setActiveProfileId] = useState<DevProfileId>(
    ANDROID ? "fresh" : "demo",
  );
  const [state, setState] = useState<PersistedState>(
    ANDROID ? createFreshUserState : createDefaultState,
  );
  const [voiceDraft,setVoiceDraft]=useState<FamilyEntry|null>(null);
  const [onboardingForced, setOnboardingForced] = useState(false);
  const [activeRecoveryLeak, setActiveRecoveryLeak] =
    useState<MoneyLeak | null>(null);
  const activeRecoveryLeakRef = useRef<MoneyLeak | null>(null);
  const [liveSmsBanner, setLiveSmsBanner] = useState<IngestedSmsEvent | null>(
    null,
  );
  const seenSmsIdsRef = useRef<Set<string>>(new Set());
  const lastPollRef = useRef<string>("");
  const inFlightRef = useRef(false);
  const hasHydratedRef = useRef(false);

  // Hydrate from localStorage safely after mount without synchronous setState in effect
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        let initialProfile: DevProfileId = ANDROID ? "fresh" : "demo";
        if (IS_DEV) {
          const savedProfile = window.localStorage.getItem(DEV_PROFILE_KEY);
          if (savedProfile === "fresh") {
            initialProfile = "fresh";
          }
        }
        setActiveProfileId(initialProfile);

        const raw =
          initialProfile === "fresh"
            ? window.localStorage.getItem(FRESH_STORAGE_KEY)
            : (window.localStorage.getItem(STORAGE_KEY) ??
              window.localStorage.getItem(LEGACY_STORAGE_KEY));

        setState(
          parsePersistedState(
            raw,
            initialProfile === "fresh"
              ? createFreshUserState
              : createDefaultState,
          ),
        );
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

  // A widget window shares the Android WebView storage with the main activity.
  useEffect(()=>{
    if(!ANDROID||location.pathname==="/quick")return;
    const sync=(e:StorageEvent)=>{
      if(e.key===FRESH_STORAGE_KEY&&e.newValue)setState(parsePersistedState(e.newValue,createFreshUserState));
    };
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[]);

  // Persist to localStorage after initial hydration
  useEffect(() => {
    if (!hasHydratedRef.current || location.pathname==="/quick") return;
    try {
      window.localStorage.setItem(
        getStorageKeyForProfile(activeProfileId),
        JSON.stringify(state),
      );
    } catch {
      window.alert(
        "Storage full. Export a backup before closing Rupiya. Recent changes may not be saved.",
      );
    }
  }, [state, activeProfileId]);

  const setLanguage = useCallback((language: IndianLanguageCode) => {
    setState((prev) => ({ ...prev, language }));
  }, []);

  const addScanResult = useCallback((scan: XRayScanResult) => {
    setState((prev) => {
      const existingLeakIds = new Set(prev.leaks.map((l) => l.id));
      const freshLeaks = scan.leaks.filter((l) => !existingLeakIds.has(l.id));

      const existingWarrantyIds = new Set(prev.warranties.map((w) => w.id));
      const freshWarranties = scan.warranties.filter(
        (w) => !existingWarrantyIds.has(w.id),
      );

      const nextConvenienceTaxes = scan.convenienceTax
        ? [
            scan.convenienceTax,
            ...prev.convenienceTaxes.filter(
              (c) =>
                !(
                  c.platform === scan.convenienceTax?.platform &&
                  c.itemSubtotalInr === scan.convenienceTax?.itemSubtotalInr
                ),
            ),
          ]
        : prev.convenienceTaxes;

      const existingTxnIds = new Set(prev.transactions.map((t) => t.id));
      const scanTxns: ActivityTransaction[] =
        Array.isArray(scan.transactions) && scan.transactions.length > 0
          ? scan.transactions
              .filter((t) => !existingTxnIds.has(t.id))
              .map((t) => ({
                ...t,
                receiptText: scan.rawExtractedPreview?.slice(0, 3000),
              }))
          : freshLeaks.map((l) => ({
              id: `txn_${l.id}`,
              merchant: l.merchant,
              amountInr: l.amountInr,
              date: l.detectedDate,
              paymentRail:
                l.category === "upi_autopay_trap"
                  ? "UPI AutoPay"
                  : l.category === "credit_card_fee"
                    ? "Card"
                    : "UPI",
              category: l.category.replace(/_/g, " "),
              isLeak: true,
              leakId: l.id,
              source: scan.sourceLabel,
              note: l.title,
            }));

      return {
        ...prev,
        leaks: [...freshLeaks, ...prev.leaks],
        transactions: [...scanTxns, ...prev.transactions],
        warranties: [...freshWarranties, ...prev.warranties],
        convenienceTaxes: nextConvenienceTaxes,
        lastScanResult: scan,
        onboardingDismissed: true,
      };
    });
  }, []);

  const completeOnboarding = useCallback(
    (patch?: Partial<UserFinancialProfile>) => {
      setOnboardingForced(false);
      setState((prev) => ({
        ...prev,
        profile: patch ? { ...prev.profile, ...patch } : prev.profile,
        onboardingDismissed: true,
      }));
    },
    [],
  );

  const reopenOnboarding = useCallback(() => {
    setOnboardingForced(true);
  }, []);

  const ingestLiveSmsEvent = useCallback((event: IngestedSmsEvent) => {
    if (seenSmsIdsRef.current.has(event.id)) return;
    seenSmsIdsRef.current.add(event.id);
    if (event.receivedAt && event.receivedAt > lastPollRef.current) {
      lastPollRef.current = event.receivedAt;
    }

    setLiveSmsBanner(event);

    // Pre-payment OTPs are not completed spends yet — show banner only
    if (event.kind === "otp_checkout") {
      return;
    }

    setState((prev) => {
      const hasTxn = prev.transactions.some(
        (t) => t.id === event.transaction.id,
      );
      const nextTransactions = hasTxn
        ? prev.transactions
        : [event.transaction, ...prev.transactions];

      let nextLeaks = prev.leaks;
      if (event.leak && !prev.leaks.some((l) => l.id === event.leak?.id)) {
        nextLeaks = [event.leak, ...prev.leaks];
      }

      return {
        ...prev,
        leaks: nextLeaks,
        transactions: nextTransactions,
        onboardingDismissed: true,
      };
    });
  }, []);

  // Global background polling for live ingested SMS / OTP alerts (survives route navigation)
  useEffect(() => {
    let cancelled = false;
    if(location.pathname==="/quick")return;
    let activeController: AbortController | null = null;
    if (!lastPollRef.current) {
      lastPollRef.current = new Date().toISOString();
    }

    const pollSmsEvents = async () => {
      if (inFlightRef.current || cancelled) return;
      inFlightRef.current = true;
      const controller = new AbortController();
      activeController = controller;

      try {
        const since = lastPollRef.current;
        const res = await fetch(
          `/api/ingest/sms?since=${encodeURIComponent(since)}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!res.ok || cancelled) return;

        const data = (await res.json()) as
          IngestedSmsEvent[] | { events?: IngestedSmsEvent[] };
        const events = Array.isArray(data)
          ? data
          : Array.isArray(data?.events)
            ? data.events
            : [];

        if (events.length === 0 || cancelled) return;

        for (const ev of [...events].reverse()) {
          if (ev?.id) {
            ingestLiveSmsEvent(ev);
          }
          if (ev?.receivedAt && ev.receivedAt > lastPollRef.current) {
            lastPollRef.current = ev.receivedAt;
          }
        }
      } catch {
        // Fail silently when offline, aborted, or endpoint unavailable
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
        inFlightRef.current = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void pollSmsEvents();
    }, 4000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      activeController?.abort();
      inFlightRef.current = false;
    };
  }, [ingestLiveSmsEvent]);

  const dismissLiveSmsBanner = useCallback(() => {
    setLiveSmsBanner(null);
  }, []);

  const updateLeakStatus = useCallback(
    (id: string, status: LeakStatus, recoveredAmountInr?: number) => {
      const fallbackLeak =
        activeRecoveryLeakRef.current?.id === id
          ? activeRecoveryLeakRef.current
          : null;

      setState((prev) => {
        const exists = prev.leaks.some((leak) => leak.id === id);
        if (exists) {
          return {
            ...prev,
            leaks: prev.leaks.map((leak) => {
              if (leak.id !== id) return leak;
              return {
                ...leak,
                status,
                recoveredAmountInr:
                  status === "recovered"
                    ? (recoveredAmountInr ??
                      leak.recoveredAmountInr ??
                      leak.amountInr)
                    : (recoveredAmountInr ?? leak.recoveredAmountInr),
              };
            }),
          };
        }

        if (!fallbackLeak) return prev;

        const upsertedLeak: MoneyLeak = {
          ...fallbackLeak,
          status,
          recoveredAmountInr:
            status === "recovered"
              ? (recoveredAmountInr ??
                fallbackLeak.recoveredAmountInr ??
                fallbackLeak.amountInr)
              : (recoveredAmountInr ?? fallbackLeak.recoveredAmountInr),
        };
        return {
          ...prev,
          leaks: [upsertedLeak, ...prev.leaks],
        };
      });

      setActiveRecoveryLeak((curr) => {
        if (!curr || curr.id !== id) return curr;
        const next: MoneyLeak = {
          ...curr,
          status,
          recoveredAmountInr:
            status === "recovered"
              ? (recoveredAmountInr ??
                curr.recoveredAmountInr ??
                curr.amountInr)
              : (recoveredAmountInr ?? curr.recoveredAmountInr),
        };
        activeRecoveryLeakRef.current = next;
        return next;
      });
    },
    [],
  );

  const addCooldown = useCallback(
    (
      item: Omit<CooldownItem, "id" | "lockedAt" | "unlocksAt" | "status">,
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
    [],
  );

  const resolveCooldown = useCallback(
    (id: string, resolution: "rescued" | "bought") => {
      setState((prev) => ({
        ...prev,
        cooldowns: prev.cooldowns.map((item) =>
          item.id === id ? { ...item, status: resolution } : item,
        ),
      }));
    },
    [],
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

  const removeFamilyEntry = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      familyEntries: prev.familyEntries.filter((entry) => entry.id !== id),
    }));
  }, []);

  const updateProfile = useCallback((patch: Partial<UserFinancialProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  }, []);

  const openRecoveryDrawer = useCallback((leak: MoneyLeak) => {
    activeRecoveryLeakRef.current = leak;
    setActiveRecoveryLeak(leak);
  }, []);

  const closeRecoveryDrawer = useCallback(() => {
    activeRecoveryLeakRef.current = null;
    setActiveRecoveryLeak(null);
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = ANDROID ? createFreshUserState() : createDefaultState();
    setState(fresh);
    activeRecoveryLeakRef.current = null;
    setActiveRecoveryLeak(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const resetFreshProfile = useCallback(() => {
    if (!IS_DEV) return;
    const empty = createFreshUserState();
    setState(empty);
    activeRecoveryLeakRef.current = null;
    setActiveRecoveryLeak(null);
    try {
      window.localStorage.removeItem(FRESH_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const switchDevProfile = useCallback((nextProfile: DevProfileId) => {
    if (!IS_DEV) return;
    activeRecoveryLeakRef.current = null;
    setActiveRecoveryLeak(null);
    setActiveProfileId(nextProfile);
    try {
      window.localStorage.setItem(DEV_PROFILE_KEY, nextProfile);
      const raw = window.localStorage.getItem(
        getStorageKeyForProfile(nextProfile),
      );
      setState(
        parsePersistedState(
          raw,
          nextProfile === "fresh" ? createFreshUserState : createDefaultState,
        ),
      );
    } catch {
      setState(
        nextProfile === "fresh" ? createFreshUserState() : createDefaultState(),
      );
    }
  }, []);

  const visibleLeaks = useMemo(
    () =>
      state.leaks.filter(
        (leak) =>
          leak.corrected || leak.status !== "open" || hasSupportedAmount(leak),
      ),
    [state.leaks],
  );

  const computed = useMemo(() => {
    let totalMonthlyLeaksInr = 0;
    let totalOneTimeOpenInr = 0;
    let recoveredFromLeaksInr = 0;
    let openLeaksCount = 0;

    for (const leak of visibleLeaks) {
      const isActive = leak.status === "open" || leak.status === "disputed";
      if (leak.status !== "recovered")
        recoveredFromLeaksInr += leak.recoveredAmountInr ?? 0;
      if (isActive) {
        openLeaksCount += 1;
        if (leak.isRecurringMonthly) {
          totalMonthlyLeaksInr += leak.amountInr;
        } else {
          totalOneTimeOpenInr +=
            leak.amountInr - (leak.recoveredAmountInr ?? 0);
        }
      } else if (leak.status === "recovered") {
        recoveredFromLeaksInr += leak.recoveredAmountInr ?? leak.amountInr;
      }
    }

    const rescuedFromCooldownsInr = state.cooldowns.reduce(
      (sum, item) => (item.status === "rescued" ? sum + item.priceInr : sum),
      0,
    );

    return {
      totalMonthlyLeaksInr,
      totalOneTimeOpenInr,
      tenYearSipLostInr: monthlyLeakToSipValue(totalMonthlyLeaksInr),
      recoveredFromLeaksInr,
      rescuedFromCooldownsInr,
      totalMoneyRescuedInr: recoveredFromLeaksInr + rescuedFromCooldownsInr,
      openLeaksCount,
    };
  }, [visibleLeaks, state.cooldowns]);

  const value = useMemo<ChupkeSeContextValue>(
    () => ({
      voiceDraft,setVoiceDraft,
      editRecords: setState,
      backup: () =>
        JSON.stringify(state, (key, value) =>
          key === "audioDataUrl" ? null : value,
        ),
      restore: (raw) => {
        if (!raw && activeProfileId !== "fresh")
          window.localStorage.removeItem(LEGACY_STORAGE_KEY);
        setActiveRecoveryLeak(null);
        setLiveSmsBanner(null);
        setState(parsePersistedState(raw, createFreshUserState));
        setOnboardingForced(false);
      },
      activeProfileId,
      switchDevProfile,
      resetFreshProfile,
      language: state.language,
      setLanguage,
      leaks: visibleLeaks,
      transactions: state.transactions,
      onboardingDismissed: state.onboardingDismissed,
      onboardingForced,
      completeOnboarding,
      reopenOnboarding,
      liveSmsBanner,
      ingestLiveSmsEvent,
      dismissLiveSmsBanner,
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
      removeFamilyEntry,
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
      activeProfileId,
      switchDevProfile,
      resetFreshProfile,
      voiceDraft,
      state,
      setLanguage,
      onboardingForced,
      completeOnboarding,
      reopenOnboarding,
      liveSmsBanner,
      ingestLiveSmsEvent,
      dismissLiveSmsBanner,
      addScanResult,
      updateLeakStatus,
      addCooldown,
      resolveCooldown,
      addFirewallEvaluation,
      addFamilyEntry,
      removeFamilyEntry,
      updateProfile,
      activeRecoveryLeak,
      openRecoveryDrawer,
      closeRecoveryDrawer,
      resetDemoData,
      computed,
      visibleLeaks,
    ],
  );

  return (
    <ChupkeSeContext.Provider value={value}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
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
