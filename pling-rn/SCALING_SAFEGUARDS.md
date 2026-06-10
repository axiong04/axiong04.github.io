# Scaling safeguards — cap the bill, block abuse

Goal: make it **impossible** to wake up to a surprise bill. Do these once, before reps start sharing.
The headline is the **hard billing cap** — past a dollar amount you pick, billing turns OFF and the
app pauses (annoying, not bankrupting).

---

## 1. HARD billing cap (the safety net) — `capBilling` function

This is the one that guarantees you can't go broke. A GCP **Budget** publishes cost updates to a
**Pub/Sub** topic; the `capBilling` function (in `functions/src/index.ts`) **disables billing** when
actual cost passes the budget.

### One-time setup

1. **Create the Pub/Sub topic** (name must be `billing-alerts` to match the function):
   ```bash
   gcloud pubsub topics create billing-alerts --project pling-bb7d3
   ```

2. **Create a budget wired to that topic** — Console → **Billing → Budgets & alerts → Create budget**:
   - Scope: your project (`pling-bb7d3`).
   - Amount: **$20** (or whatever your max tolerable loss is).
   - Thresholds: 50% / 90% / 100% (email alerts — early warning).
   - **Manage notifications → Connect a Pub/Sub topic → `billing-alerts`.** ← critical, this is what
     triggers the function.

3. **Install the dep + deploy** the function:
   ```bash
   cd functions && npm install        # pulls @google-cloud/billing
   firebase deploy --only functions:capBilling
   ```

4. **Grant the function permission to disable billing.** Its runtime service account needs the
   billing role. Find the account (Console → Cloud Functions → capBilling → Details, or it's
   `pling-bb7d3@appspot.gserviceaccount.com` / a `...-compute@` account), then:
   ```bash
   gcloud billing accounts list      # note your BILLING_ACCOUNT_ID
   gcloud billing accounts add-iam-policy-binding BILLING_ACCOUNT_ID \
     --member="serviceAccount:SERVICE_ACCOUNT_EMAIL" \
     --role="roles/billing.projectManager"
   ```

### Test it
Temporarily set the budget to **$0.01**, wait for the next cost export (can take a few hours — billing
data isn't instant), confirm billing flips off, then set the budget back to $20 and **re-enable billing**
(Console → Billing → link the account again).

### When it fires
Billing OFF = Blaze services stop: **Functions, Storage, outbound SMS** all pause; Firestore drops to
free-tier limits. The app degrades, it doesn't bankrupt you. Re-enable manually once you've handled the
spike (and probably raise the budget — a spike that hit $20 means you have traction worth funding).

> ⚠️ Caveat: billing cost data is delayed (hours), so this is a backstop, not a real-time circuit
> breaker. Pair it with the abuse + rate-limit guards below so you never approach the cap by accident.

---

## 2. Block SMS abuse (the #1 wallet-killer)

An attacker scripting your phone-auth to blast verification texts is what actually nukes a budget.

- **SMS region policy** (cheapest, do this NOW) — Console → **Authentication → Settings → SMS region
  policy → Allow** only the countries you serve (e.g. US/CA). Blocks international premium-rate SMS
  pumping, the most common abuse. Two clicks, huge protection.
- **Built-in verification** — Firebase phone auth already does silent app verification (APNs on iOS /
  Play Integrity on Android, reCAPTCHA on web). Make sure you're on a **dev build** (not just Expo Go)
  so the silent native path is active.
- **App Check** (when you do the native dev build) — enforces that only your real app can call
  Auth/Functions. JS-SDK App Check on RN is limited, so enable it once you ship a native build with
  `@react-native-firebase` or App Attest/Play Integrity. Then set `enforceAppCheck: true` on
  `precheckSignup` (in `functions/src/index.ts`).

---

## 3. Daily signup cap (`precheckSignup`)

Already wired: the client calls `precheckSignup` before sending an SMS (`app/auth.tsx`). It increments a
daily counter (`counters/signups_YYYY-MM-DD`) and refuses past `DAILY_SIGNUP_CAP` (800/day). A viral
surge or leaked abuse then gets turned away for the day instead of charging you. Tune the cap in
`functions/src/index.ts`. Deploy with the others:
```bash
firebase deploy --only functions:precheckSignup
```

---

## 4. Free credits

- You have the **$300 GCP credit** — it covers the early scaling phase outright.
- Apply for **Google for Startups Cloud Program** (Firebase/GCP credits, often $2k–$25k for early
  startups) and the **Firebase startup perks**. 10k engaged users across 10 schools is a fundable
  metric — use it.

---

## 5. The math (so you're not scared)

| users (engaged) | Firestore $/mo | SMS |
|---|---|---|
| 100 | $0–10 | $0 (under 10k/mo free) |
| 1k | $50–150 | ~$0 unless a signup spike |
| 10k | $500–1500 | the spiky line — region policy + daily cap tame it |

Steady-state is **predictable and fundable**. The only uncapped risks are **abuse** (→ §2) and a
**signup spike** (→ §3), and the **hard cap (§1)** bounds everything else. Set §1 + §2 today and your
worst case is "app pauses at $20," not "wallet explodes."
```
