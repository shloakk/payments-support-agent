# Stripe Integration Reference — STRIPE.md

This document covers the Stripe event mapping, agent action definitions, test payment
method tokens, and webhook ingestion templates. Read this alongside MEMORY.md before
touching any Stripe or XTrace code.

Stripe API reference: https://stripe.com/docs/api
Stripe test cards: https://stripe.com/docs/testing

---

## Test payment method tokens

Use these Stripe test tokens in `scripts/seed-stripe.ts` when attaching payment methods.
These are Stripe-defined test tokens — do not invent new ones.

| Token | Card | Behavior |
|---|---|---|
| `pm_card_visa` | Visa 4242 | Always succeeds |
| `pm_card_mastercard` | Mastercard 5555 | Always succeeds |
| `pm_card_amex` | Amex 0005 | Always succeeds |
| `pm_card_chargeDeclined` | Visa 0002 | Always declines (card_declined) |
| `pm_card_chargeDeclinedInsufficientFunds` | Visa | Declines with insufficient_funds |
| `pm_card_chargeDeclinedDoNotHonor` | Visa | Declines with do_not_honor |

**Demo user payment method assignment:**
- Alice: start with `pm_card_chargeDeclinedInsufficientFunds` to simulate the decline,
  then update to `pm_card_visa` to represent her current method on file
- Bob: use `pm_card_chargeDeclined` (then `pm_card_chargeDeclinedDoNotHonor` for second failure),
  then update to `pm_card_mastercard` to represent the recently updated method
- Carol: use `pm_card_chargeDeclinedInsufficientFunds` for the failed first charge,
  then `pm_card_amex` as the current method

---

## Stripe customer metadata

Tag every demo customer with metadata so the webhook handler can resolve `user_id`
without relying solely on `stripe-ids.json`:

```ts
await stripe.customers.create({
  name: 'Alice Chen',
  email: 'alice@demo.xtrace.test',
  metadata: {
    demo_user_id: 'user_alice',
    demo: 'true',
  },
});
```

In the webhook handler, resolve `user_id` like this:
```ts
const customerId = event.data.object.customer as string;
const customer = await stripe.customers.retrieve(customerId) as Stripe.Customer;
const userId = customer.metadata?.demo_user_id;
```

This is more reliable than `stripe-ids.json` alone and works even if the JSON is stale.

---

## Stripe event → XTrace ingestion mapping

Each entry shows the Stripe event type, the data to extract, and the message pair to ingest.
All messages are ingested via `memoryClient.memories.ingest({ messages, user_id, conv_id })`.
Use `conv_id: \`webhook_${event.id}\`` to make ingestion idempotent per event.

---

### `payment_intent.payment_failed`

```ts
const pi = event.data.object as Stripe.PaymentIntent;
const amount = (pi.amount / 100).toFixed(2);
const date = new Date(pi.created * 1000).toLocaleDateString();
const code = pi.last_payment_error?.decline_code ?? 'unknown';
const message = pi.last_payment_error?.message ?? 'Payment was declined.';

messages: [
  {
    role: 'user',
    content: `A charge of $${amount} failed on ${date}. Decline code: ${code}. Reason: ${message}.`
  },
  {
    role: 'assistant',
    content: `Failed charge: $${amount} on ${date}. Code: ${code}. ${message}`
  }
]
```

---

### `payment_intent.succeeded`

```ts
const pi = event.data.object as Stripe.PaymentIntent;
const amount = (pi.amount / 100).toFixed(2);
const date = new Date(pi.created * 1000).toLocaleDateString();

messages: [
  {
    role: 'user',
    content: `A charge of $${amount} succeeded on ${date}.`
  },
  {
    role: 'assistant',
    content: `Successful charge: $${amount} on ${date}.`
  }
]
```

---

### `charge.dispute.created`

```ts
const dispute = event.data.object as Stripe.Dispute;
const amount = (dispute.amount / 100).toFixed(2);
const reason = dispute.reason;
const date = new Date(dispute.created * 1000).toLocaleDateString();

messages: [
  {
    role: 'user',
    content: `A dispute was opened on ${date} for $${amount}. Reason: ${reason}. Status: needs_response.`
  },
  {
    role: 'assistant',
    content: `Open dispute: $${amount}, ${reason}, opened ${date}, needs_response.`
  }
]
```

---

### `charge.dispute.closed`

```ts
const dispute = event.data.object as Stripe.Dispute;
const amount = (dispute.amount / 100).toFixed(2);
const status = dispute.status; // 'won' or 'lost'
const date = new Date(dispute.created * 1000).toLocaleDateString();

messages: [
  {
    role: 'user',
    content: `The dispute for $${amount} opened on ${date} has been closed. Outcome: ${status}.`
  },
  {
    role: 'assistant',
    content: `Dispute closed: $${amount}, outcome ${status}.`
  }
]
```

---

### `charge.refunded`

```ts
const charge = event.data.object as Stripe.Charge;
const refund = charge.refunds?.data[0];
const amount = refund ? (refund.amount / 100).toFixed(2) : 'unknown';
const type = charge.refunded ? 'full' : 'partial';
const date = new Date((refund?.created ?? charge.created) * 1000).toLocaleDateString();

messages: [
  {
    role: 'user',
    content: `A ${type} refund of $${amount} was issued on ${date}.`
  },
  {
    role: 'assistant',
    content: `${type} refund: $${amount} issued ${date}.`
  }
]
```

---

### `customer.subscription.updated`

```ts
const sub = event.data.object as Stripe.Subscription;
const prev = event.data.previous_attributes as Partial<Stripe.Subscription>;
const status = sub.status;
const prevStatus = prev?.status;
const planName = sub.items.data[0]?.price?.nickname ?? sub.items.data[0]?.price?.id;

const change = prevStatus && prevStatus !== status
  ? `Subscription status changed from ${prevStatus} to ${status}.`
  : `Subscription updated. Current plan: ${planName}, status: ${status}.`;

messages: [
  { role: 'user', content: change },
  { role: 'assistant', content: change }
]
```

---

### `customer.subscription.deleted`

```ts
const sub = event.data.object as Stripe.Subscription;
const date = new Date(sub.canceled_at! * 1000).toLocaleDateString();
const reason = sub.cancellation_details?.reason ?? 'not specified';

messages: [
  {
    role: 'user',
    content: `Subscription was canceled on ${date}. Reason: ${reason}.`
  },
  {
    role: 'assistant',
    content: `Subscription canceled: ${date}, reason: ${reason}.`
  }
]
```

---

## Agent action definitions

Defined in `lib/actions.ts`. Each action has an Anthropic tool definition, an eligibility
check, and an execution function.

---

### `propose_refund`

**Tool description for Claude:**
> Propose issuing a refund when the customer explicitly requests one and you have a charge ID in the customer context. Use for full or partial refunds. Do not propose refunds for disputes — those are handled separately.

**Eligibility check:**
```ts
const charge = await stripe.charges.retrieve(params.chargeId);
if (charge.refunded) return { eligible: false, reason: 'Charge has already been fully refunded.' };
if (charge.status !== 'succeeded') return { eligible: false, reason: 'Only succeeded charges can be refunded.' };
const ageInDays = (Date.now() / 1000 - charge.created) / 86400;
if (ageInDays > 90) return { eligible: false, reason: 'Charge is older than 90 days and is outside the refund window.' };
return { eligible: true };
```

**Execution:**
```ts
const refund = await stripe.refunds.create({
  charge: params.chargeId,
  amount: params.amountCents,  // omit for full refund
  reason: params.reason,
});
// Ingest result into XTrace
```

---

### `propose_payment_link`

**Tool description for Claude:**
> Propose sending a payment method update link when the customer needs to update their card. Use when their card is declined, expired, or they explicitly request a new payment method.

**Execution:**
```ts
const session = await stripe.billingPortal.sessions.create({
  customer: stripeCustomerId,
  return_url: `${process.env.NEXT_PUBLIC_URL}/`,
});
return { url: session.url };
// Return the URL to the frontend — do not open it automatically
```

The ActionCard for this action shows the URL as a copyable link, not a redirect.

---

### `propose_retry`

**Tool description for Claude:**
> Propose retrying the most recent failed subscription invoice when the customer has updated their payment method and wants to retry immediately.

**Eligibility check:**
```ts
const invoices = await stripe.invoices.list({ customer: stripeCustomerId, status: 'open', limit: 1 });
if (invoices.data.length === 0) return { eligible: false, reason: 'No open invoices to retry.' };
```

**Execution:**
```ts
const invoice = await stripe.invoices.pay(invoices.data[0].id);
```

---

### `propose_cancel`

**Tool description for Claude:**
> Propose canceling the subscription only when the customer explicitly and unambiguously requests cancellation. Always confirm the customer understands this is irreversible before proposing.

**Execution:**
```ts
await stripe.subscriptions.cancel(params.subscriptionId);
```

This action requires a second confirmation in the ActionCard — show an extra warning:
"This will cancel immediately with no refund for the current billing period."

---

## Decline codes reference

Map these in `lib/stripe-to-xtrace.ts` to human-readable reasons for ingestion:

| Code | Human-readable reason |
|---|---|
| `insufficient_funds` | The card had insufficient funds at the time of the charge |
| `card_declined` | The card was declined by the issuing bank |
| `do_not_honor` | The card issuer declined the transaction |
| `expired_card` | The card has expired |
| `incorrect_cvc` | The CVC code was incorrect |
| `card_velocity_exceeded` | Too many charges attempted in a short period |
| `fraudulent` | The charge was flagged as potentially fraudulent |
| `lost_card` | The card has been reported lost |
| `stolen_card` | The card has been reported stolen |

---

## Webhook verification

Always verify the Stripe signature before processing. Return 400 on verification failure,
200 on all other outcomes (including unmapped event types).

```ts
let event: Stripe.Event;
try {
  const body = await req.text();
  const sig = req.headers.get('stripe-signature')!;
  event = stripe.webhooks.constructEvent(body, sig, config.stripeWebhookSecret);
} catch (err) {
  console.error('Webhook signature verification failed:', err);
  return new Response('Invalid signature', { status: 400 });
}
```

---

## Triggering test events

```bash
# Payment failures
stripe trigger payment_intent.payment_failed

# Disputes
stripe trigger charge.dispute.created

# Refunds
stripe trigger charge.refunded

# Subscription changes
stripe trigger customer.subscription.updated
stripe trigger customer.subscription.deleted

# Send a specific event to a specific customer (useful for targeted demos)
stripe events resend evt_xxx
```
