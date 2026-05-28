import Stripe from 'stripe';
import fs from 'fs';
import path from 'path';

type IngestMessage = { role: 'user' | 'assistant'; content: string };

export type StripeIngestPayload = {
  messages: IngestMessage[];
  userId: string;
};

function loadStripeIds(): Record<string, string> {
  try {
    const p = path.join(process.cwd(), 'stripe-ids.json');
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as Record<string, string>;
  } catch {
    return {};
  }
}

function resolveUserId(customerId: string, stripeIds: Record<string, string>): string | null {
  for (const [userId, cid] of Object.entries(stripeIds)) {
    if (cid === customerId) return userId;
  }
  return null;
}

function extractCustomerId(obj: Record<string, unknown>): string | null {
  if (typeof obj.customer === 'string') return obj.customer;
  if (typeof obj.customer === 'object' && obj.customer && 'id' in obj.customer) {
    return (obj.customer as { id: string }).id;
  }
  return null;
}

export function stripeToXTraceMessages(event: Stripe.Event): StripeIngestPayload | null {
  const stripeIds = loadStripeIds();
  const obj = event.data.object as unknown as Record<string, unknown>;

  const customerId = extractCustomerId(obj) ?? (typeof obj.id === 'string' && obj.object === 'customer' ? obj.id : null);
  if (!customerId) return null;

  const userId = resolveUserId(customerId, stripeIds);
  if (!userId) return null;

  const messages = buildMessages(event);
  if (!messages) return null;

  return { messages, userId };
}

function buildMessages(event: Stripe.Event): IngestMessage[] | null {
  switch (event.type) {
    case 'payment_intent.payment_failed': {
      const pi = event.data.object as Stripe.PaymentIntent;
      const amount = (pi.amount / 100).toFixed(2);
      const date = new Date(pi.created * 1000).toLocaleDateString();
      const code = pi.last_payment_error?.decline_code ?? 'unknown';
      const message = pi.last_payment_error?.message ?? 'Payment was declined.';
      return [
        { role: 'user', content: `A charge of $${amount} failed on ${date}. Decline code: ${code}. Reason: ${message}.` },
        { role: 'assistant', content: `Failed charge: $${amount} on ${date}. Code: ${code}. ${message}` },
      ];
    }

    case 'payment_intent.succeeded': {
      const pi = event.data.object as Stripe.PaymentIntent;
      const amount = (pi.amount / 100).toFixed(2);
      const date = new Date(pi.created * 1000).toLocaleDateString();
      return [
        { role: 'user', content: `A charge of $${amount} succeeded on ${date}.` },
        { role: 'assistant', content: `Successful charge: $${amount} on ${date}.` },
      ];
    }

    case 'charge.dispute.created': {
      const dispute = event.data.object as Stripe.Dispute;
      const amount = (dispute.amount / 100).toFixed(2);
      const reason = dispute.reason;
      const date = new Date(dispute.created * 1000).toLocaleDateString();
      return [
        { role: 'user', content: `A dispute was opened on ${date} for $${amount}. Reason: ${reason}. Status: needs_response.` },
        { role: 'assistant', content: `Open dispute: $${amount}, ${reason}, opened ${date}, needs_response.` },
      ];
    }

    case 'charge.dispute.updated': {
      const dispute = event.data.object as Stripe.Dispute;
      const amount = (dispute.amount / 100).toFixed(2);
      const status = dispute.status;
      return [
        { role: 'user', content: `Dispute status updated for $${amount}. New status: ${status}.` },
        { role: 'assistant', content: `Dispute updated: $${amount}, status now ${status}.` },
      ];
    }

    case 'charge.dispute.closed': {
      const dispute = event.data.object as Stripe.Dispute;
      const amount = (dispute.amount / 100).toFixed(2);
      const status = dispute.status;
      const date = new Date(dispute.created * 1000).toLocaleDateString();
      return [
        { role: 'user', content: `The dispute for $${amount} opened on ${date} has been closed. Outcome: ${status}.` },
        { role: 'assistant', content: `Dispute closed: $${amount}, outcome ${status}.` },
      ];
    }

    case 'charge.refunded': {
      const charge = event.data.object as Stripe.Charge;
      const refund = charge.refunds?.data[0];
      const amount = refund ? (refund.amount / 100).toFixed(2) : 'unknown';
      const type = charge.refunded ? 'full' : 'partial';
      const date = new Date((refund?.created ?? charge.created) * 1000).toLocaleDateString();
      return [
        { role: 'user', content: `A ${type} refund of $${amount} was issued on ${date}.` },
        { role: 'assistant', content: `${type} refund: $${amount} issued ${date}.` },
      ];
    }

    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription;
      const prev = event.data.previous_attributes as Partial<Stripe.Subscription> | undefined;
      const status = sub.status;
      const prevStatus = prev?.status;
      const planName = sub.items.data[0]?.price?.nickname ?? sub.items.data[0]?.price?.id ?? 'unknown';
      const change =
        prevStatus && prevStatus !== status
          ? `Subscription status changed from ${prevStatus} to ${status}.`
          : `Subscription updated. Current plan: ${planName}, status: ${status}.`;
      return [
        { role: 'user', content: change },
        { role: 'assistant', content: change },
      ];
    }

    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      const date = sub.canceled_at
        ? new Date(sub.canceled_at * 1000).toLocaleDateString()
        : new Date().toLocaleDateString();
      const reason = sub.cancellation_details?.reason ?? 'not specified';
      return [
        { role: 'user', content: `Subscription was canceled on ${date}. Reason: ${reason}.` },
        { role: 'assistant', content: `Subscription canceled: ${date}, reason: ${reason}.` },
      ];
    }

    case 'invoice.payment_failed': {
      const inv = event.data.object as Stripe.Invoice;
      const amount = ((inv.amount_due ?? 0) / 100).toFixed(2);
      const date = new Date((inv.created ?? 0) * 1000).toLocaleDateString();
      const num = inv.number ?? 'unknown';
      return [
        { role: 'user', content: `Invoice ${num} for $${amount} failed to pay on ${date}.` },
        { role: 'assistant', content: `Invoice failed: ${num}, $${amount}, ${date}.` },
      ];
    }

    case 'invoice.paid': {
      const inv = event.data.object as Stripe.Invoice;
      const amount = ((inv.amount_paid ?? 0) / 100).toFixed(2);
      const date = new Date((inv.status_transitions?.paid_at ?? inv.created ?? 0) * 1000).toLocaleDateString();
      return [
        { role: 'user', content: `Invoice paid: $${amount} on ${date}.` },
        { role: 'assistant', content: `Invoice paid: $${amount} on ${date}.` },
      ];
    }

    case 'customer.updated': {
      const prev = event.data.previous_attributes as Record<string, unknown> | undefined;
      const changed = prev ? Object.keys(prev).join(', ') : 'details';
      return [
        { role: 'user', content: `Customer record updated. Changed: ${changed}.` },
        { role: 'assistant', content: `Customer updated: ${changed} changed.` },
      ];
    }

    default:
      return null;
  }
}
