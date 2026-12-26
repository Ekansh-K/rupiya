import type {
  FirewallPersonaId,
  IndianLanguageCode,
  XRayScanResult,
} from "@/types/chupkese";

export interface DemoXRayPack {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  docTypeHint: XRayScanResult["docType"];
  sourceLabel: string;
  rawText: string;
  previewHighlights: string[];
}

export interface DemoFirewallPreset {
  id: string;
  label: string;
  language: IndianLanguageCode;
  text: string;
  persona: FirewallPersonaId;
}

export interface DemoFamilyPreset {
  id: string;
  label: string;
  memberName: string;
  memberRole: string;
  language: IndianLanguageCode;
  text: string;
  estimatedAmountInr: number;
  hint: string;
}

export const DEMO_XRAY_PACKS: DemoXRayPack[] = [
  {
    id: "hdfc-upi-statement",
    title: "HDFC Bank + UPI Monthly Statement (Nov–Dec 2026)",
    subtitle:
      "₹1→₹499 AutoPay trap, 3 zombie OTT/cloud subs, forex DCC fee, 80D health claim & return-window alert",
    badge: "Most Popular",
    docTypeHint: "bank_statement",
    sourceLabel: "HDFC_Savings_Statement_NovDec2026.pdf",
    previewHighlights: [
      "₹1 → ₹499/mo FitPulse UPI AutoPay trap",
      "₹1,147/mo in 3 zombie subscriptions (Zee5, SonyLIV, CloudVault)",
      "₹648 HDFC Credit Card Forex DCC + Late Fee",
      "₹4,200 Apollo Diagnostics (Section 80D tax deduction missed)",
      "₹24,990 Sony WH-1000XM5 (7-day return expires in 3 days)",
    ],
    rawText: `HDFC BANK LIMITED — SAVINGS ACCOUNT STATEMENT
Account Holder: Arjun Sharma | A/C No: XXXX XXXX 4821 | Period: 01-Nov-2026 to 26-Dec-2026
Branch: Koramangala 4th Block, Bengaluru | IFSC: HDFC0000053

DATE        NARRATION                                                    REF NO.           DEBIT (INR)   CREDIT (INR)
----------------------------------------------------------------------------------------------------------------------
01-Nov-2026 NEFT CR-TECHVERSE INDIA PVT LTD-SALARY OCT 2026              NEFT2611019821                 75,000.00
02-Nov-2026 UPI/AUTOPAY/FITPULSE-TRIAL/7-DAY VERIFICATION MANDATE        UPI630619842101        1.00
04-Nov-2026 UPI/P2M/ZEE5 PREMIUM AUTOPAY/RECURRING MANDATE               UPI630844192011      299.00
06-Nov-2026 UPI/P2M/SONYLIV ANNUAL/MONTHLY PLAN AUTOPAY                  UPI631099281722      399.00
09-Nov-2026 UPI/AUTOPAY/FITPULSE-PRO-RENEW/AUTO DEBIT                    UPI631377120984      499.00
11-Nov-2026 UPI/P2M/CLOUDVAULT PRO 2TB AUTOPAY                           UPI631562901843      449.00
15-Nov-2026 UPI/P2P/RAMESH LANDLORD RENT NOV                             UPI631955102938   18,000.00
18-Nov-2026 HDFC CREDIT CARD — FOREX DCC MARKUP + LATE FEE (CARD *9142)  CC261118004921       648.00
24-Nov-2026 UPI/P2M/APOLLO PHARMACY & DIAGNOSTICS (80D ELIGIBLE)         UPI632849201122    4,200.00
            [Receipt Note: Preventive Health Checkup + Parents Rx — Eligible u/s 80D]
01-Dec-2026 NEFT CR-TECHVERSE INDIA PVT LTD-SALARY NOV 2026              NEFT2612018812                 75,000.00
04-Dec-2026 UPI/P2M/ZEE5 PREMIUM AUTOPAY/RECURRING MANDATE               UPI633844192099      299.00
06-Dec-2026 UPI/P2M/SONYLIV ANNUAL/MONTHLY PLAN AUTOPAY                  UPI634099281801      399.00
09-Dec-2026 UPI/AUTOPAY/FITPULSE-PRO-RENEW/AUTO DEBIT                    UPI634377121102      499.00
11-Dec-2026 UPI/P2M/CLOUDVAULT PRO 2TB AUTOPAY                           UPI634562901911      449.00
22-Dec-2026 AMAZON INDIA — SONY WH-1000XM5 HEADPHONES (ORDER #404-8821)  UPI635691028374   24,990.00
            [Invoice: 7-Day Replacement/Return Window till 29-Dec-2026 | 1-Year Sony India Warranty till 22-Dec-2027]
24-Dec-2026 UPI/P2M/SRI BALAJI KIRANA STORE                              UPI635812093412      685.00`,
  },
  {
    id: "zepto-swiggy-checkout",
    title: "Swiggy + Zepto Late-Night Checkout Bill",
    subtitle:
      "53% Convenience Tax exposed: rain surge, handling fee, platform fee, pre-ticked charity tip & GST on fees",
    badge: "53% Hidden Tax",
    docTypeHint: "quick_commerce",
    sourceLabel: "Swiggy_Zepto_Checkout_Screenshots.png",
    previewHighlights: [
      "Item Subtotal ₹290 → Final Bill ₹444 (+53.1% Convenience Tax!)",
      "Pre-ticked ₹20 Feeding India tip (drip-pricing dark pattern)",
      "Rain Surge ₹35 + Delivery ₹45 + Handling ₹28 + Platform ₹12 + GST ₹14",
      "Blinkit cart adds ₹25 Small Cart Fee + ₹19 Handling + ₹25 Surge",
    ],
    rawText: `=== RECEIPT 1: SWIGGY INSTAMART / FOOD LATE-NIGHT CHECKOUT ===
Order ID: #SWG-20261224-99412 | Time: 11:42 PM | Bengaluru
Items:
  1x Paneer Tikka Roll ................................. ₹195.00
  1x Cold Coffee Bottle (250ml) ........................ ₹95.00
----------------------------------------------------------------
Item Total                                               ₹290.00
Delivery Partner Fee                                      ₹45.00
Rain Surge Fee (High Demand)                              ₹35.00
Handling & Packaging Charges                              ₹28.00
Platform Fee (Non-refundable)                             ₹12.00
[✓] Feeding India Donation Tip (Pre-selected by default)  ₹20.00
GST & Restaurant Charges on Fees                          ₹14.00
----------------------------------------------------------------
TO PAY                                                   ₹444.00
(Note: ₹154.00 in extra fees on ₹290.00 of food = 53.1% Convenience Tax)

=== RECEIPT 2: BLINKIT / ZEPTO 10-MIN GROCERY ORDER ===
Order ID: #BLK-882104 | Time: 10:15 PM | Mumbai
Items:
  1x Amul Gold Milk 1L + Bread + Eggs .................. ₹168.00
----------------------------------------------------------------
Item Total                                               ₹168.00
Small Cart Fee (Order under ₹199)                         ₹25.00
Handling Charge                                           ₹19.00
Late Night / Surge Fee                                    ₹25.00
Delivery Fee                                              ₹30.00
[✓] Rider Appreciation Tip (Auto-checked)                 ₹20.00
----------------------------------------------------------------
GRAND TOTAL                                              ₹287.00`,
  },
  {
    id: "hospital-restaurant-bill",
    title: "Apex Clinic Handwritten/Discharge Bill + Bistro Bill",
    subtitle:
      "6x inflated consumables kit, duplicate dressing fee, admin surcharge & illegal 10% restaurant service charge",
    badge: "CCPA + Overcharge",
    docTypeHint: "hospital_bill",
    sourceLabel: "ApexClinic_And_Bistro_Receipts.pdf",
    previewHighlights: [
      "Consumables Kit ₹2,450 (6x MRP inflation on gloves/cotton/syringe)",
      "Duplicate Dressing Charge ₹600 billed twice on same visit",
      "Unexplained Admin & Misc Surcharge ₹750",
      "Mandatory 10% Restaurant Service Charge ₹340 on top of GST (CCPA illegal)",
    ],
    rawText: `=== DOCUMENT 1: APEX MULTISPECIALITY CLINIC — OPD / DAYCARE BILL ===
Bill No: AMC/2026/12/4418 | Date: 21-Dec-2026 | Patient: Meera Nair | Pune
-------------------------------------------------------------------------
1. Specialist Consultation Fee (Dr. R. Kulkarni)                ₹800.00
2. Consumables Kit (Gloves / Syringe / Cotton / PPE Bundle)   ₹2,450.00
   [Note: Unitemized bundle; standard MRP approx. ₹350–₹400]
3. Minor Wound Dressing Charge (10:15 AM)                       ₹600.00
4. Minor Wound Dressing Charge — Follow-up Entry (10:15 AM)     ₹600.00
   [Duplicate timestamp & same procedure billed twice]
5. Admin & Misc Surcharge (File + Bio-Waste Handling)           ₹750.00
-------------------------------------------------------------------------
TOTAL PAYABLE                                                 ₹5,200.00

=== DOCUMENT 2: THE COPPER KETTLE BISTRO — INDIRANAGAR, BENGALURU ===
Invoice: CKB-9921 | Date: 23-Dec-2026 | Table 14 (4 Guests)
-------------------------------------------------------------------------
Food & Beverages Subtotal                                     ₹3,400.00
Service Charge @ 10% (Mandatory — Staff Welfare)                ₹340.00
CGST @ 2.5% (applied on Subtotal + Service Charge)               ₹93.50
SGST @ 2.5% (applied on Subtotal + Service Charge)               ₹93.50
-------------------------------------------------------------------------
NET PAYABLE                                                   ₹3,927.00
[CCPA Guidelines 2022: Mandatory service charge by restaurants is illegal & unfair trade practice]`,
  },
  {
    id: "upi-sms-alerts",
    title: "Forwarded Bank & UPI SMS Alerts (5 Messages)",
    subtitle:
      "Failed UPI ₹1,850 unreversed for 4 days (RBI ₹100/day penalty), ₹2 trial AutoPay mandate & ₹1,180 card fee",
    badge: "RBI TAT Eligible",
    docTypeHint: "sms_alerts",
    sourceLabel: "Forwarded_Bank_SMS_Alerts.txt",
    previewHighlights: [
      "Failed UPI ₹1,850 not reversed in 4 days → ₹100/day RBI TAT compensation",
      "₹2 QuickStream trial AutoPay silently arms ₹599/mo auto-debit",
      "ICICI Coral Credit Card ₹1,000 Annual Fee + ₹180 GST debited",
      "Minimum Amount Due SMS trap (43.2% annual interest)",
    ],
    rawText: `[SMS 1 — 22-Dec-2026, 08:14 PM — SBIUPI]
Dear Customer, A/C X6721 debited by Rs.1,850.00 on 22Dec26 via UPI Ref 635688291044 to MERCHANT-PAYU. Transaction FAILED at beneficiary bank. If not auto-reversed within T+1 day, contact branch. [Status on 26-Dec-2026: Still NOT refunded — 4 days elapsed! Eligible for RBI TAT Rs.100/day auto-compensation]

[SMS 2 — 23-Dec-2026, 02:30 PM — HDFCBK]
UPI AutoPay Mandate CREATED for Rs.2.00 (Trial) to QUICKSTREAM-PLUS. Mandate UMN: 9f82ab10@hdfcbank. Recurring limit set up to Rs.599.00/month starting 30-Dec-2026.

[SMS 3 — 24-Dec-2026, 11:05 AM — ICICIB]
Annual Renewal Fee of Rs.1,000.00 + GST Rs.180.00 (Total Rs.1,180.00) has been debited to your ICICI Coral Credit Card XX4410 on 24-Dec-2026.

[SMS 4 — 25-Dec-2026, 12:18 AM — HDFCBK]
Rs.299.00 auto-debited via UPI AutoPay towards JIO-HOTSTAR SUPER MONTHLY (Ref 635901124512).

[SMS 5 — 25-Dec-2026, 09:00 AM — HDFCCC]
HDFC Millennia Card XX9142 Statement Generated: Total Due Rs.28,450. Pay ONLY Minimum Amount Due Rs.1,422 by 05-Jan to stay active! (Interest @ 3.6% p.m. / 43.2% p.a. applies on remaining balance)`,
  },
];

export const DEMO_FIREWALL_PRESETS: DemoFirewallPreset[] = [
  {
    id: "hinglish-sneakers",
    label: "Hinglish · 50% Off Sneakers",
    language: "hi-IN",
    persona: "indian_papa",
    text: "Yaar Myntra pe Nike sneakers aur ek winter jacket pe 50% off flash sale chal rahi hai, sirf ₹7,499 mein mil raha hai aur sirf 20 minute bache hain! Le loon kya?",
  },
  {
    id: "tamil-iphone-emi",
    label: "Tamil · Late-Night iPhone EMI",
    language: "ta-IN",
    persona: "ruthless_ca",
    text: "இப்ப ராத்திரி 1 மணிக்கு Flipkart-ல iPhone 16 Pro No-Cost EMI ₹5,999/month-ல வருது, கூடவே Swiggy-ல ₹850 பிரியாணி ஆர்டர் பண்ணலாம்னு தோணுது. வாங்கலாமா?",
  },
  {
    id: "telugu-keyboard",
    label: "Telugu · Mechanical Keyboard",
    language: "te-IN",
    persona: "elder_sister",
    text: "Amazon lightning deal lo ₹9,200 wireless mechanical keyboard 40% discount lo undi. Naaku already working keyboard undi kani idhi chala cool ga undi, konala?",
  },
  {
    id: "marathi-gadget",
    label: "Marathi · Weekend Smartwatch",
    language: "mr-IN",
    persona: "indian_papa",
    text: "Weekend sale madhe ₹11,500 chi navin smartwatch ghyaychi ichha zhaliye, credit card var instant ₹1,000 cashback pan miltoy. Gheu ka?",
  },
  {
    id: "english-supplement",
    label: "English · Gym Supplement Sub",
    language: "en-IN",
    persona: "ruthless_ca",
    text: "Should I buy this ₹4,800/month premium whey + pre-workout auto-renewing subscription pack? An Instagram influencer gave a 15% code expiring tonight.",
  },
];

export const DEMO_FAMILY_PRESETS: DemoFamilyPreset[] = [
  {
    id: "family-hindi-mom-pharmacy",
    label: "Hindi · Maa (Pharmacy Bill)",
    memberName: "Sunita Devi",
    memberRole: "Mother (Maa)",
    language: "hi-IN",
    estimatedAmountInr: 1850,
    hint: "Detects inflated ₹450 extra wellness pack added to BP medicine bill",
    text: "बेटा, आज मेडिकल स्टोर से पापा की बीपी की दवाई ली थी, कुल ₹1,850 का बिल बना। दुकान वाले ने बिना पूछे ₹450 का एक विटामिन पैक भी जोड़ दिया और बोला डॉक्टर ने लिखा है।",
  },
  {
    id: "family-tamil-dad-eb-sms",
    label: "Tamil · Appa (EB Bill + ₹1 SMS)",
    memberName: "Subramanian",
    memberRole: "Father (Appa)",
    language: "ta-IN",
    estimatedAmountInr: 2340,
    hint: "Catches ₹1 trial SMS AutoPay trap alongside legitimate electricity bill",
    text: "இந்த மாசம் கரண்ட் பில் ₹2,340 ஆன்லைன்ல கட்டினேன். அப்போ ஒரு ₹1 UPI மெசேஜ் வந்துச்சு, கிளிக் பண்ணா அடுத்த வாரம் ₹499 ஆட்டோ-டெபிட் ஆகும்னு போட்டுருக்கு, பயமா இருக்கு.",
  },
  {
    id: "family-marathi-aaji-kirana",
    label: "Marathi · Aaji (Kirana & Milk)",
    memberName: "Kamala Aaji",
    memberRole: "Grandmother (Aaji)",
    language: "mr-IN",
    estimatedAmountInr: 1260,
    hint: "Clean cash ledger entry for household kirana & monthly milkman",
    text: "आज किराणा दुकानात ₹780 चे तेल, डाळ आणि तांदूळ घेतले आणि दूधवाल्याला आठवड्याचे ₹480 रोख दिले. एकूण ₹1,260 खर्च झाले.",
  },
  {
    id: "family-bengali-uncle-lab",
    label: "Bengali · Kaku (Diagnostic Lab)",
    memberName: "Subrata Kaku",
    memberRole: "Uncle (Kaku)",
    language: "bn-IN",
    estimatedAmountInr: 3100,
    hint: "Flags duplicate blood test charge of ₹650 on lab receipt",
    text: "আজ ডায়াগনস্টিক ল্যাবে সুগার আর থাইরয়েড টেস্ট করালাম, মোট ₹3,100 নিয়েছে। বিলে দেখছি কমপ্লিট ব্লাড কাউন্ট ₹650 দু'বার লেখা আছে।",
  },
];
