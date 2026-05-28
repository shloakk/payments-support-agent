# Payment Support Agent v2 — CLAUDE.md

## What this project is

A B2C payment support agent that demonstrates persistent, context-aware memory across
customer support conversations. v2 adds real Stripe integration, a webhook pipeline that
keeps XTrace memory current in real-time, an agent action system that can execute Stripe
operations, and an admin panel for the ops view.

XTrace Memory API is the persistence layer. Stripe is the payment backend. Claude is the
reasoning engine. There is no other database.

---

## Commands

```bash
npm run dev                           # Start dev server at localhost:3000
npm run build                         # Production build — run to check type errors
npm run lint                          # ESLint
npx tsx scripts/seed-stripe.ts        # Create Stripe test customers + seed XTrace
stripe listen --forward-to localhost:3000/api/stripe/webhook   # Forward Stripe webhooks
```

Run the Stripe CLI command in a second terminal alongside `npm run dev`. Both must be
running for the webhook pipeline to work locally.

---

## Environment setup

```
XTRACE_API_KEY=xtk_...
XTRACE_ORG_ID=org_...
ANTHROPIC_API_KEY=sk-ant-...
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

`STRIPE_WEBHOOK_SECRET` is printed by the Stripe CLI when you run `stripe listen`.
Copy it fresh each time — it rotates per CLI session.

---

## Architecture

### Data flow

```
Stripe test customers (created by seed script)
  └─ stripe-ids.json  (maps user_id ↔ Stripe customer ID)

Runtime: Stripe event fires
  └─ /api/stripe/webhook
       ├─ Verify signature
       ├─ Map event → XTrace messages (lib/stripe-to-xtrace.ts)
       └─ Ingest into XTrace (fire and forget)

Runtime: User sends message
  └─ /api/chat
       ├─ Check for proactive alerts (recent unresolved facts)
       ├─ Search XTrace for relevant facts
       ├─ Call Claude with facts + action tools
       ├─ If Claude calls a tool: return ProposedAction to frontend
       └─ Stream text response

Runtime: User confirms an action
  └─ /api/stripe/action
       ├─ Check eligibility via Stripe API
       ├─ Execute action (refund, portal link, retry, cancel)
       ├─ Ingest result into XTrace
       └─ Return summary to frontend
```

### Agent action flow (important)

Claude proposes actions via Anthropic tool use. The frontend intercepts the tool call
and renders an ActionCard. The user must confirm before `/api/stripe/action` is called.
Claude never executes anything directly — it only proposes. Execution is always gated
by explicit user confirmation in the UI.

---

## Key files

| File | Purpose |
|---|---|
| `lib/stripe.ts` | Stripe client singleton |
| `lib/stripe-to-xtrace.ts` | Maps Stripe events → XTrace ingestion messages |
| `lib/actions.ts` | Agent action definitions, eligibility checks, Stripe execution |
| `lib/xtrace.ts` | XTrace client singleton |
| `lib/anthropic.ts` | Anthropic client singleton |
| `lib/config.ts` | Typed env var access — no `process.env` elsewhere |
| `lib/prompts.ts` | All system prompt logic including action tool descriptions |
| `lib/types.ts` | All shared types |
| `scripts/seed-stripe.ts` | Creates real Stripe test customers, seeds XTrace |
| `stripe-ids.json` | Maps `user_id` → `stripe_customer_id` (gitignore this) |
| `app/api/stripe/webhook/route.ts` | Stripe webhook → XTrace pipeline |
| `app/api/stripe/action/route.ts` | Executes confirmed agent actions via Stripe |
| `app/api/chat/route.ts` | Core agent loop with proactive alerts and action tools |
| `app/admin/page.tsx` | Admin panel |
| `STRIPE.md` | Stripe integration reference: event mapping, action definitions, test IDs |
| `MEMORY.md` | XTrace schema, fact taxonomy, ingestion patterns |

---

## Conventions

**TypeScript**
- Strict mode. No `any`. All types in `lib/types.ts`.
- Run `npm run build` before considering anything done.

**Singletons**
- Import `stripe` from `lib/stripe.ts`, `memoryClient` from `lib/xtrace.ts`,
  `anthropicClient` from `lib/anthropic.ts`. Never instantiate inline.

**Stripe IDs**
- Never hardcode Stripe IDs. Always resolve via `stripe-ids.json` or fetch from Stripe.
- The agent must not fabricate Stripe IDs. If a charge ID isn't in XTrace facts, say so.

**Webhook handler**
- Always return 200 to Stripe — even on mapping errors or unknown event types.
- Log errors rather than returning non-200, which causes Stripe to retry and duplicate ingestion.
- Fire ingestion and forget — do not await `pollUntilDone` in the webhook handler.

**Action gating**
- `/api/stripe/action` must call `checkEligibility` before `executeAction` every time.
- Do not skip eligibility checks even if Claude already checked — Stripe state may have
  changed between the proposal and the confirmation.
- After any action, always ingest the result into XTrace.

**Prompts**
- All prompt logic in `lib/prompts.ts`. Tool definitions live here too.
- No prompt strings or tool schemas defined inline in route files.

**Streaming**
- Stream Claude responses. Do not buffer.
- If Claude returns a tool call, stop the stream, extract the tool call, return it as
  `proposedAction` in the response alongside whatever text was streamed.

**Proactive alerts**
- Only surface proactive alerts when the conversation message history is empty (first turn).
- Do not re-surface the same alert if the user has already addressed it in this session.

**Admin panel**
- Poll for fresh data every 10 seconds in `StripeEventFeed`. Use `setInterval` + cleanup.
- The admin panel is read-only. It never calls `/api/stripe/action` directly.

---

## Test setup

Three demo users are created by `scripts/seed-stripe.ts`:

| User | Stripe email | Scenario |
|---|---|---|
| Alice Chen | alice@demo.xtrace.test | Premium plan, recent decline, open dispute |
| Bob Martinez | bob@demo.xtrace.test | Basic plan past_due, recently updated card |
| Carol Kim | carol@demo.xtrace.test | Trial expiring, first charge failed |

To trigger a live Stripe event during a demo:
```bash
stripe trigger payment_intent.payment_failed
stripe trigger charge.dispute.created
stripe trigger charge.refunded
```

Or use the Stripe Dashboard → Developers → Events → Send test webhook.

---

## What not to do

- **No database.** XTrace is the persistence layer.
- **No auth.** This is a demo prototype.
- **Never execute a Stripe action without user confirmation.** Claude proposes, user confirms.
- **Never return non-200 from the webhook handler.** Log errors instead.
- **Never use `process.env` outside `lib/config.ts`.**
- **Never ingest full conversation transcripts.** Summaries and structured facts only.
- **Never ingest on every chat turn.** Only at conversation resolution.
- **Never fabricate Stripe IDs in prompts or responses.**
- **Don't put tool schemas in route files.** They belong in `lib/prompts.ts`.
- **Don't commit `stripe-ids.json` or `.env.local`.** Add both to `.gitignore`.
