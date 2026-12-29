export type IndianLanguageCode =
  | "en-IN"
  | "hi-IN"
  | "ta-IN"
  | "te-IN"
  | "mr-IN"
  | "bn-IN"
  | "kn-IN"
  | "gu-IN"
  | "ml-IN"
  | "pa-IN"
  | "od-IN";

export interface LanguageOption {
  code: IndianLanguageCode;
  name: string;
  nativeName: string;
  shortLabel: string;
  defaultSpeaker: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en-IN", name: "English (India)", nativeName: "English", shortLabel: "EN", defaultSpeaker: "shubh_enhi_banking" },
  { code: "hi-IN", name: "Hindi", nativeName: "हिन्दी", shortLabel: "हि", defaultSpeaker: "shubh_enhi_banking" },
  { code: "ta-IN", name: "Tamil", nativeName: "தமிழ்", shortLabel: "த", defaultSpeaker: "shubh_enhi_banking" },
  { code: "te-IN", name: "Telugu", nativeName: "తెలుగు", shortLabel: "తె", defaultSpeaker: "shubh_enhi_banking" },
  { code: "mr-IN", name: "Marathi", nativeName: "मराठी", shortLabel: "म", defaultSpeaker: "shubh_enhi_banking" },
  { code: "bn-IN", name: "Bengali", nativeName: "বাংলা", shortLabel: "বা", defaultSpeaker: "roopa_bn_conversational" },
  { code: "kn-IN", name: "Kannada", nativeName: "ಕನ್ನಡ", shortLabel: "ಕ", defaultSpeaker: "shubh_enhi_banking" },
  { code: "gu-IN", name: "Gujarati", nativeName: "ગુજરાતી", shortLabel: "ગુ", defaultSpeaker: "pooja_gu_conversational" },
  { code: "ml-IN", name: "Malayalam", nativeName: "മലയാളം", shortLabel: "മ", defaultSpeaker: "shubh_enhi_banking" },
  { code: "pa-IN", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ", shortLabel: "ਪੰ", defaultSpeaker: "shubh_enhi_banking" },
  { code: "od-IN", name: "Odia", nativeName: "ଓଡ଼ିଆ", shortLabel: "ଓ", defaultSpeaker: "shubh_enhi_banking" },
];

export type SarvamProductTag =
  | "Document AI"
  | "Sarvam Prism"
  | "Sarvam 105B"
  | "Token Factory"
  | "Saaras v4"
  | "Dictate"
  | "Bulbul v4 Flash"
  | "Mayura";

export type LeakCategory =
  | "upi_autopay_trap"
  | "zombie_subscription"
  | "dark_pattern_fee"
  | "credit_card_fee"
  | "bill_overcharge"
  | "illegal_service_charge"
  | "missed_tax_reimbursement";

export type LeakStatus = "open" | "disputed" | "recovered" | "dismissed";

export interface PrismLeakScores {
  isLeakProb?: number; // 0-1
  overchargeOrTrapProb?: number; // 0-1
  recoverabilityProb?: number; // 0-1
  severityLabel: "low" | "medium" | "high" | "critical";
  severityScore: number; // 0-4
  latencyMs?: number;
}

export interface MoneyLeak {
  id: string;
  title: string;
  merchant: string;
  category: LeakCategory;
  amountInr: number;
  isRecurringMonthly: boolean;
  annualizedDrainInr: number;
  detectedDate: string;
  sourceDoc: string;
  evidenceMatched?: boolean;
  transactionRef?: string;
  summary: string;
  evidenceSnippet: string;
  indianRuleHint: string;
  prism: PrismLeakScores;
  status: LeakStatus;
  recoveredAmountInr?: number;
  reviewed?: boolean;
  reference?: string;
  followUp?: string;
  corrected?: boolean;
}

export interface ConvenienceTaxBreakdown {
  platform: string;
  itemSubtotalInr: number;
  hiddenFeesInr: number;
  convenienceTaxPercent: number;
  feeItems: { label: string; amountInr: number; isDarkPattern: boolean }[];
}

export interface WarrantyItem {
  id: string;
  productName: string;
  merchant: string;
  purchaseDate: string;
  amountInr: number;
  returnEvidence?: string;
  returnDeadline: string;
  warrantyUntil: string;
  daysLeftReturn: number;
  sourceDoc: string;
}

export interface XRayScanResult {
  scanId: string;
  sourceLabel: string;
  docType: "bank_statement" | "quick_commerce" | "hospital_bill" | "restaurant_bill" | "sms_alerts" | "handwritten_receipt";
  rawExtractedPreview: string;
  leaks: MoneyLeak[];
  transactions?: ActivityTransaction[];
  convenienceTax?: ConvenienceTaxBreakdown | null;
  warranties: WarrantyItem[];
  totalMonthlyLeakInr: number;
  totalOneTimeRecoverableInr: number;
  tenYearSipLostInr: number;
  productsUsed: SarvamProductTag[];
  prismLatencyMs: number;
  scannedAt: string;
}

export interface ActivityTransaction {
  receiptText?: string;
  attachment?:string;
  splitWith?: string[];
  id: string;
  merchant: string;
  amountInr: number;
  date: string;
  paymentRail: "UPI" | "UPI AutoPay" | "Card" | "NetBanking" | "Cash";
  category: string;
  isLeak: boolean;
  leakId?: string;
  source: string;
  note?: string;
}

export interface IngestedSmsEvent {
  id: string;
  kind: "otp_checkout" | "autopay_leak" | "debit_leak" | "failed_upi" | "routine_debit";
  rawSms: string;
  sender: string;
  merchant: string;
  amountInr: number;
  paymentRail: ActivityTransaction["paymentRail"];
  summary: string;
  prismRiskProb: number;
  prismLatencyMs: number;
  workHoursCost?: number;
  leak?: MoneyLeak | null;
  transaction: ActivityTransaction;
  productsUsed: SarvamProductTag[];
  receivedAt: string;
}

export interface FirewallTurn {
  role: "user" | "assistant";
  content: string;
  englishContent?: string;
  audioDataUrl?: string | null;
}

export interface RecoveryKit {
  leakId: string;
  ruleCitation: string;
  subject: string;
  recipientHint: string;
  disputeEmailBody: string;
  rbiOrNchEscalation: string;
  upiRevocationSteps: string[];
  negotiationScript: {
    openingLine: string;
    expectedPushback: string;
    counterReply: string;
    closingLine: string;
  };
  audioScriptForRehearsal: string;
  productsUsed: SarvamProductTag[];
}

export type FirewallPersonaId = "indian_papa" | "ruthless_ca" | "elder_sister" | "best_friend" | "coach";

export type FirewallDiscussionStyle =
  | "firm_disapproval"
  | "cold_numbers"
  | "gentle_pause";

export type FirewallRebuttalStyle =
  | "challenge_excuses"
  | "show_math"
  | "calm_questions";

export interface FirewallEvaluation {
  id: string;
  queryText: string;
  detectedLanguage: string;
  itemName: string;
  estimatedPriceInr: number;
  workHoursCost: number;
  goalDelayDays: number;
  tenYearSipValueInr: number;
  persona: FirewallPersonaId;
  prism: {
    regretProbability: number; // 0-1
    fomoProbability: number; // 0-1
    spendCategory: string;
    verdict: "approve" | "cooldown_48h" | "hard_block";
    verdictProbabilities: Record<string, number>;
    latencyMs: number;
  };
  personaResponseNative: string;
  personaResponseEnglish: string;
  audioDataUrl?: string | null;
  productsUsed: SarvamProductTag[];
  createdAt: string;
}

export interface CooldownItem {
  evaluationId?:string;
  id: string;
  itemName: string;
  priceInr: number;
  personaUsed: FirewallPersonaId;
  regretProbability: number;
  lockedAt: string;
  unlocksAt: string;
  status: "cooling" | "rescued" | "bought";
}

export interface FamilyEntry {
  splitWith?: string[];
  receiptText?: string;
  attachment?:string;
  id: string;
  memberName: string;
  memberRole: string;
  spokenLanguage: IndianLanguageCode;
  rawTranscript: string;
  cleanedDictation: string;
  englishSummary: string;
  translatedSummary?: string;
  amountInr: number;
  category: string;
  flaggedAsLeak: boolean;
  leakNote?: string;
  prismRiskProb: number;
  createdAt: string;
}

export interface UserFinancialProfile {
  familyMode?: boolean;
  autoplay?: boolean;
  hideAmounts?: boolean;
  incomeSkipped?: boolean;
  monthlyIncomeInr: number;
  monthlyWorkHours: number;
  savingsGoalName: string;
  savingsGoalTargetInr: number;
  savingsGoalCurrentInr: number;
  discussionStyle?: FirewallDiscussionStyle;
  rebuttalStyle?: FirewallRebuttalStyle;
  familyMembers?: string[];
  preferredPersona?: FirewallPersonaId;
  personaManuallyOverridden?: boolean;
}
