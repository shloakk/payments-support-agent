# Memory Schema — MEMORY.md

This document defines what gets stored in XTrace, how it's structured, how ingestion works,
and how search is used at runtime. Read this before touching any XTrace-related code.

XTrace SDK reference: https://docs.mem.xtrace.ai

---

## Scoping

Every memory is scoped to a `user_id`. All search and ingest calls include this field.
XTrace will never surface one customer's facts to another agent session.

| Field | Pattern | Example |
|---|---|---|
| `user_id` | `user_{name}` | `user_alice` |
| `conv_id` | `conv_{unix_timestamp}` | `conv_1716912000` |

Use a fixed `conv_id` like `seed_initial` for seed data. Use `conv_${Date.now()}` for
post-conversation ingestion at runtime.

---

## Fact taxonomy

XTrace extracts facts automatically from ingested message pairs. You do not label them
manually — the server decides what becomes a fact, artifact, or episode. Write your seed
messages to be explicit and unambiguous so extraction is accurate.

The following categories are used in this project. They inform the color-coding in the
memory panel (see `components/FactCard.tsx`).

### Subscription facts — Blue
Long-lived, low decay rate. Superseded when plan changes.

- Current plan name and monthly/annual price
- Subscription status: `active`, `past_due`, `trialing`, `canceled`
- Billing cycle: monthly or annual
- Trial end date (if trialing)
- Next billing date

### Charge facts — Yellow
Moderate decay. Recent charges are more relevant than older ones.

- Charge amount and date
- Charge outcome: `succeeded` or `failed`
- Decline code if failed (`insufficient_funds`, `card_declined`, `do_not_honor`,
  `card_velocity_exceeded`, `expired_card`, `incorrect_cvc`)
- Human-readable decline reason
- Whether a retry is pending and when

### Payment method facts — Yellow
Long-lived, superseded when user updates their method.

- Card type: Visa, Mastercard, Amex, Discover
- Last 4 digits
- Expiry month and year
- Whether the method is verified

### Dispute facts — Red
High priority, superseded when the dispute resolves.

- Dispute reason (e.g., "item not received", "unauthorized charge")
- Amount in dispute
- Date opened
- Status: `under_review`, `won`, `lost`

### Refund facts — Green
Moderate decay.

- Refund amount
- Refund type: `full` or `partial`
- Date issued or date pending
- Reason for refund

### Support history facts — Gray
Long-lived.

- Number of prior support contacts
- Date and topic of last contact
- Whether prior issues were resolved

---

## Ingestion pattern

Facts are ingested as realistic conversational message pairs. XTrace extracts structure from
the content — you do not pre-classify. Write messages that are explicit and factual.

### Seed ingestion (one user)

```ts
import { memoryClient } from '../lib/xtrace';

const job = await memoryClient.memories.ingest({
  messages: [
    {
      role: 'user',
      content: `I am Alice Chen on the Premium plan at $29.99 per month. My subscription is active.
                My next billing date is June 25, 2026. I have been a customer for 14 months.`
    },
    {
      role: 'assistant',
      content: `Alice Chen. Premium plan, $29.99/month, active. Next billing June 25. Account age 14 months.`
    },
    {
      role: 'user',
      content: `My last charge of $29.99 on May 25, 2026 failed with decline code insufficient_funds.
                The charge before that on April 25, 2026 for $29.99 succeeded.`
    },
    {
      role: 'assistant',
      content: `Last charge: $29.99, May 25, failed (insufficient_funds). Prior charge: $29.99, April 25, succeeded.`
    },
    {
      role: 'user',
      content: `I have an open dispute on a $89 charge from May 20, 2026. Reason: item not received. Status: under review.`
    },
    {
      role: 'assistant',
      content: `Open dispute: $89, May 20, item not received, under review.`
    },
    {
      role: 'user',
      content: `A partial refund of $12.50 was issued to my account on May 13, 2026 due to a billing error.`
    },
    {
      role: 'assistant',
      content: `Partial refund: $12.50, issued May 13, reason: billing error.`
    },
    {
      role: 'user',
      content: `My payment method is a Visa card ending in 4242, expiry 03/27. It is verified.`
    },
    {
      role: 'assistant',
      content: `Payment method: Visa ending 4242, exp 03/27, verified.`
    },
    {
      role: 'user',
      content: `I have contacted support 2 times before. Most recent contact was May 21, 2026, about a billing question. Issue was resolved.`
    },
    {
      role: 'assistant',
      content: `Prior support contacts: 2. Last contact: May 21, billing question, resolved.`
    }
  ],
  user_id: 'user_alice',
  conv_id: 'seed_initial'
});

const done = await memoryClient.memories.jobs.pollUntilDone(job.id);
console.log(`user_alice seeded: ${done.result?.memories_created} facts created`);
```

Repeat this pattern for `user_bob` and `user_carol` with their respective data.

---

### Post-conversation ingestion (runtime)

Called from `/api/ingest` after a session is marked resolved. Ingest a summary of what
happened — not the full transcript.

```ts
const job = await memoryClient.memories.ingest({
  messages: [
    {
      role: 'user',
      content: `Customer Alice Chen contacted support about a failed charge on May 25 (insufficient_funds).
                She was advised to update her payment method and retry.`
    },
    {
      role: 'assistant',
      content: `Support contact logged May 28, 2026. Issue: failed charge May 25 (insufficient_funds).
                Resolution: advised to update payment method. Outcome: pending customer action.`
    }
  ],
  user_id: 'user_alice',
  conv_id: `conv_${Date.now()}`
});

await memoryClient.memories.jobs.pollUntilDone(job.id);
```

---

## Search pattern

Called at the start of each chat turn before invoking Claude.

```ts
const results = await memoryClient.memories.search({
  query: userMessage,          // The user's raw message is a good query
  filters: { user_id },        // Always scope by user
  limit: 8                     // 8 facts is a good balance of context vs. token use
});

const facts = results.data.map(m => ({
  id: m.id,
  text: m.text,
  score: m.score ?? 0,
  type: inferFactType(m.text)  // See lib/types.ts for type inference logic
}));
```

### Injecting facts into the system prompt

```ts
// In lib/prompts.ts

export function buildSystemPrompt(facts: RetrievedFact[]): string {
  const contextBlock = facts.length > 0
    ? `CUSTOMER CONTEXT (retrieved from memory):\n${facts.map(f => `- ${f.text}`).join('\n')}`
    : 'No prior context found for this customer.';

  return `You are a payment support agent for a subscription SaaS product.
You have access to the following verified facts about the customer you are speaking with.
Use them to answer accurately. Never ask for information already present in the context.
Reference prior events naturally and proactively surface relevant context the customer may
not have mentioned.

${contextBlock}

Tone: warm, direct, and efficient. This is payment support — people are often frustrated.
Acknowledge their situation before explaining next steps.`;
}

export function buildEmptySystemPrompt(): string {
  return `You are a payment support agent. You have no prior information about this customer.
Start by asking for their name and account details before assisting with anything.`;
}
```

---

## Conflict resolution (automatic)

XTrace handles fact supersession automatically. If Bob updates his payment method from
a Visa to a Mastercard and you ingest the new one, XTrace retires the old fact. You do
not need to delete or explicitly invalidate old facts before writing new ones.

---

## Fact type inference

XTrace does not tag fact types on return. Infer them in `lib/types.ts` using keyword matching:

```ts
export function inferFactType(text: string): RetrievedFact['type'] {
  const t = text.toLowerCase();
  if (t.includes('dispute') || t.includes('chargeback')) return 'dispute';
  if (t.includes('refund')) return 'refund';
  if (t.includes('plan') || t.includes('subscription') || t.includes('trial')) return 'subscription';
  if (t.includes('charge') || t.includes('payment') || t.includes('card') || t.includes('declined')) return 'charge';
  if (t.includes('support') || t.includes('contact') || t.includes('resolved')) return 'support';
  return 'other';
}
```

---

## What not to ingest

- **Full conversation transcripts.** Ingest summaries and resolution notes, not raw dialogue.
- **Sensitive PII.** Card last4 + type is sufficient. Never ingest full card numbers, CVVs,
  or full bank account numbers.
- **Every turn of an active session.** Mid-conversation context belongs in the Claude message
  history array. Ingest only at session end.
- **Duplicate facts.** If a seed has already been run, check before re-running — XTrace will
  store duplicates since it has no concept of idempotent seeds. Add a guard flag to the seed
  script (e.g., a seeded_users.json file) to prevent re-ingestion.
