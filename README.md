# Rupiya (रुपया) — Active Indian Money-Leak Auditor & Impulse Firewall

> **Track:** Resolution 03 · **Save More Money** (Sarvam AI Year-End Hackathon 2026)  
> **Live App:** [https://rupiya-pi.vercel.app](https://rupiya-pi.vercel.app)  
> **Demo Video (16:9 Full HD · Sarvam Bulbul v4 Flash):** [Watch on Google Drive](https://drive.google.com/file/d/1JZgACYjFZgZP2wKije699pNzNfJtznY7/view?usp=sharing)  
> **Tagline:** *Expense trackers show you a sad pie chart after your money is gone. Rupiya (रुपया) catches silent leaks you didn't know existed, fights to recover your cash, and stops impulse buys before you hit Pay — across 11 Indian languages.*

---

## Why Rupiya (रुपया)?

Most Indian households don't lose ₹5,000–₹15,000/month because they forgot to log a ₹20 chai. They lose it quietly behind their back:
- **₹1 / ₹2 Micro-Tester UPI AutoPay traps** that silently auto-renew at ₹499–₹699/month.
- **45–53% Quick-Commerce "Convenience Taxes"** buried inside Swiggy, Zomato, Zepto, and Blinkit checkouts (rain surge, handling fee, packaging, platform fee, pre-ticked tips).
- **Illegal mandatory 10% restaurant service charges** (CCPA violation) & inflated hospital consumables on printed/handwritten bills.
- **Hidden Credit Card Forex DCC markups, annual fees, & unclaimed 80D medical deductions**.
- **Late-night FOMO impulse buys** ("50% off, ends tonight!").

**Rupiya (रुपया)** turns passive finance tracking into an **active Indian defense & recovery workstation** — crafted in an **Earthy Forest Hues** private-wealth editorial aesthetic as an installable **Android-first Mobile PWA + Desktop Dashboard**.

---

## Deep Sarvam AI Stack (8 Products + 11 Indian Languages)

Sarvam AI is at the core of every single workflow — not bolted on:

| Sarvam Product | Model / Endpoint | Exact Role in Rupiya (रुपया) |
| :--- | :--- | :--- |
| **Document AI** (`Sarvam Vision`) | `sarvam-vision-v1` (`/doc-ai/v1/job/parse`) | Parses PDF bank/credit-card statements, checkout screenshots, and **handwritten regional Indian bills**. |
| **Token Factory** | `gemma4` (`/v2/chat/completions`) | Instant multimodal vision fallback for rapid bill/checkout screenshot OCR. |
| **Sarvam Prism** | `sarvam-prism` (`/v2/systemone`) | ~44ms **calibrated probability engine** (`noul`, `choice`, `score`) powering Leak Confidence, Overcharge/Trap Risk, Recoverability %, 14-Day Regret Risk, and FOMO Manipulation gauges. |
| **Sarvam 105B** | `sarvam-105b` & `sarvam-105b-conversations` | Audits Indian financial clauses, extracts warranties/return deadlines, drafts RBI/CCPA dispute emails & negotiation scripts, and powers witty Indian Firewall Personas. |
| **Saaras v4** | `saaras:v4` (`/speech-to-text`, `mode: codemix`) | Captures natural Hinglish/regional voice prompts in the **Live Impulse Firewall**. |
| **Sarvam Dictate** | `/v2/dictate` (custom Indian finance vocab) | Filler-free voice logging in **Ghar Ka Khata** tuned for *UPI AutoPay, Zepto, Kirana, Dawai, Bijli, 80D*. |
| **Bulbul v4 Flash** | `bulbul:v4-flash` (`/text-to-speech`) | Sub-250ms expressive Indian personas (*Strict Indian Papa*, *Cold-Blooded CA Dost*, *Calm Elder Sister*), Call Script rehearsal audio, and **Sunday Family Audio Briefings**. |
| **Mayura** | `mayura:v1` (`/translate`) | Translates leaks, dispute audio scripts, and cross-language household logs across **11 Indian languages** (`en-IN`, `hi-IN`, `ta-IN`, `te-IN`, `mr-IN`, `bn-IN`, `kn-IN`, `gu-IN`, `ml-IN`, `pa-IN`, `od-IN`). |

---

## Core Modules

1. **Overview Dashboard (`/`)** — Earthy Forest editorial verdict row (`Monthly Silent Leaks`, `10-Yr 12% SIP Wealth Lost`, `Money Rescued`, `Actionable Leaks`), exception-first Leak Queue with live `Mayura` translation, 48-Hour Cooldown Vault, Warranty/Return Deadline Countdown, guided **Onboarding Flow**, liquid side dock, and **Settings Modal** with 6 curated palettes, screen-width modes, and circular View Transition dark mode.
2. **Leak X-Ray Scanner & Live SMS Auto-Capture (`/xray`)** — Upload any PDF statement, checkout screenshot, or handwritten receipt (or paste UPI/bank SMS) — plus **4 One-Click Indian Demo Packs** and real visual sample receipts (Swiggy checkout & handwritten clinic bill) so anyone can test the entire live pipeline in 5 seconds. Includes a dedicated **Quick-Commerce Convenience Tax X-Ray** and **Live Android SMS/OTP Auto-Capture** (`/api/ingest/sms`) that flags ₹1/₹2 UPI AutoPay traps in real time.
3. **Vasooli Recovery Drawer (Global Slide-Over)** — One click on any leak generates a real Indian recovery packet: prefilled `mailto:` dispute email citing **RBI Digital Payments TAT / AutoPay Mandate / CCPA Dark Patterns**, **one-tap GPay / PhonePe / Paytm UPI AutoPay revocation** guide, **WhatsApp share**, **30-day RBI Ombudsman (RB-IOS) & NCH 1915** escalation block, and a **4-step retention call script with live `Bulbul v4 Flash` audio rehearsal**.
4. **Live Voice Impulse Firewall (`/firewall`)** — Speak or type before buying in any of 11 Indian languages with **multi-turn voice/text pushback**. During setup (or in Settings), your discussion & rebuttal preferences **auto-assign your Firewall voice persona** (with a subtle side switch if you want to override) and adapt how `Sarvam 105B` pushes back. Translates ₹ into **Work Hours**, **Savings Goal Delay**, and **10-Yr SIP Wealth Cost**, scores calibrated **Regret & FOMO probabilities** via `Sarvam Prism`, talks back via **`Bulbul v4 Flash`**, and lets you park the spend in a **48-Hour Cooldown Vault**.
5. **Ghar Ka Khata (`/family`)** — Zero-effort family bridge where parents/family dictate bills in their mother tongue (`Sarvam Dictate`), `Prism` flags unusual overcharges/scam risks, `Mayura` translates into your dashboard language, and **`Bulbul v4 Flash`** generates a **Sunday Family Audio Briefing** in any of 11 languages.

---

## Quick Start

### 1. Prerequisites
- Node.js 20+
- Either a **Sarvam API Key** from [indus.sarvam.ai/key-management](https://indus.sarvam.ai/key-management) **OR** an active local Sarvam CLI session (`sarvam login`).

### 2. Install & Configure
```bash
npm install
cp .env.example .env.local
# Add your SARVAM_API_KEY inside .env.local (optional locally if signed in via `sarvam login`)
```

### 3. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### 4. Production Build
```bash
npm run build && npm start
```

---

## Security & Abuse Protection

- **Server-side API key isolation:** `SARVAM_API_KEY` is strictly server-side (never exposed to `NEXT_PUBLIC_*`).
- **Rate limiting & circuit breakers (`src/lib/security.ts`):** Per-IP sliding-window limits (per-minute + per-hour) and per-instance global caps across all 8 AI endpoints with standard `429` + `Retry-After` responses.
- **Same-origin & perimeter proxy (`src/proxy.ts`):** Blocks cross-site browser abuse (`Sec-Fetch-Site: cross-site`) and unauthorized direct external scraping of paid AI routes in production, plus optional `RUPIYA_SMS_WEBHOOK_SECRET` timing-safe authentication for external Android SMS forwarders.
- **Strict payload & upload validation:** 8 MB document cap + MIME allowlist on `/api/xray`, 6 MB audio cap + MIME allowlist on voice routes, strict text character caps, OTP redaction in SMS logs, sanitized error responses, `Cache-Control: no-store`, and production CSP/HSTS/X-Frame-Options headers in `next.config.ts`.

---

## Project Structure

```text
src/
├── proxy.ts                       # Next.js 16 perimeter proxy (cross-site block + no-store headers)
├── app/
│   ├── api/
│   │   ├── xray/route.ts          # Document AI + Token Factory + Sarvam 105B + Prism + Mayura
│   │   ├── ingest/sms/route.ts    # Live Android SMS/OTP auto-capture + OTP redaction + Prism
│   │   ├── recover/route.ts       # Sarvam 105B + Mayura Indian RBI/CCPA Vasooli Kit
│   │   ├── firewall/route.ts      # Saaras v4 + Prism + 105B Conversations + Bulbul v4 Flash
│   │   ├── family/log/route.ts    # Sarvam Dictate + 105B + Prism + Mayura
│   │   ├── family/digest/route.ts # 11-Language Weekly Family Audio Briefing (Bulbul v4 Flash)
│   │   ├── tts/route.ts           # Bulbul v4 Flash synthesis endpoint
│   │   └── translate/route.ts     # Mayura batch translation endpoint
│   ├── page.tsx                   # Overview Dashboard (Verdict Row, Leak Queue, SIP Impact, Vaults)
│   ├── xray/page.tsx              # Leak X-Ray Scanner + Visual Samples + Convenience Tax
│   ├── firewall/page.tsx          # Voice Impulse Firewall + Auto-Matched Persona + 48h Vault
│   └── family/page.tsx            # Ghar Ka Khata Voice Ledger + Sunday Audio Digest
├── components/
│   ├── AppShell.tsx               # Liquid Side Dock + Mobile PWA Bottom Nav + 11-Lang Switcher
│   ├── OnboardingFlow.tsx         # 4-Step Setup (Language, Baseline, Adaptive Voice Style, Ready)
│   ├── SettingsModal.tsx          # 6 Palettes, Screen Width, Language, Baseline & Rebuttal Style
│   ├── ThemeToggle.tsx            # Circular View Transition Light/Dark & Palette Engine
│   ├── RecoveryDrawer.tsx         # Global Vasooli Recovery Kit Drawer + Audio Rehearsal
│   └── RupiyaLogo.tsx             # Handcrafted Sculpted Jade Ribbon ₹ emblem
├── lib/
│   ├── sarvam.ts                  # Unified 8-product Sarvam AI client (API key + CLI auth)
│   ├── security.ts                # Rate limiting, Origin/Webhook guards, Upload & Error hardening
│   ├── finance.ts                 # INR math, 12% SIP compounding, adaptive persona matching
│   ├── demo-packs.ts              # 4 realistic Indian judge-ready sample packs + voice presets
│   ├── i18n.ts                    # Native UI copy across 11 Indian languages
│   └── store.tsx                  # SSR-safe persistent localStorage state provider
└── types/
    └── chupkese.ts                # Shared strict TypeScript contracts
```

Built with Sarvam AI for the **Sarvam Year-End Hackathon 2026** (`#SarvamYearEndHackathon`).
