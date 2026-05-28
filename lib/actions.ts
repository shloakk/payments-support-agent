import { stripe } from './stripe';
import { memoryClient } from './xtrace';
import type { AgentAction, ActionResult, EligibilityResult } from './types';

export async function checkEligibility(
  action: AgentAction,
  stripeCustomerId: string,
): Promise<EligibilityResult> {
  switch (action.type) {
    case 'refund': {
      let charge;
      try {
        charge = await stripe.charges.retrieve(action.chargeId);
      } catch {
        return { eligible: false, reason: 'Charge not found.' };
      }
      if (charge.refunded) return { eligible: false, reason: 'Charge has already been fully refunded.' };
      if (charge.status !== 'succeeded') return { eligible: false, reason: 'Only succeeded charges can be refunded.' };
      const ageInDays = (Date.now() / 1000 - charge.created) / 86400;
      if (ageInDays > 90) return { eligible: false, reason: 'Charge is older than 90 days and is outside the refund window.' };
      return { eligible: true };
    }

    case 'payment_link': {
      return { eligible: true };
    }

    case 'retry_charge': {
      const invoices = await stripe.invoices.list({ customer: stripeCustomerId, status: 'open', limit: 1 });
      if (invoices.data.length === 0) return { eligible: false, reason: 'No open invoices to retry.' };
      return { eligible: true };
    }

    case 'cancel_subscription': {
      let sub;
      try {
        sub = await stripe.subscriptions.retrieve(action.subscriptionId);
      } catch {
        return { eligible: false, reason: 'Subscription not found.' };
      }
      if (sub.status === 'canceled') return { eligible: false, reason: 'Subscription is already canceled.' };
      return { eligible: true };
    }
  }
}

export async function executeAction(
  action: AgentAction,
  userId: string,
  stripeCustomerId: string,
): Promise<ActionResult> {
  switch (action.type) {
    case 'refund': {
      const refundParams: Parameters<typeof stripe.refunds.create>[0] = {
        charge: action.chargeId,
        reason: action.reason as 'duplicate' | 'fraudulent' | 'requested_by_customer',
      };
      if (action.amount > 0) refundParams.amount = action.amount;
      const refund = await stripe.refunds.create(refundParams);
      const amountStr = (refund.amount / 100).toFixed(2);
      const summary = `Refund of $${amountStr} issued (refund ID: ${refund.id}).`;
      await ingestActionResult(userId, summary);
      return { success: true, summary, data: { refundId: refund.id, amount: refund.amount } };
    }

    case 'payment_link': {
      const baseUrl = process.env.NEXT_PUBLIC_URL ?? 'http://localhost:3000';
      const session = await stripe.billingPortal.sessions.create({
        customer: stripeCustomerId,
        return_url: `${baseUrl}/`,
      });
      const summary = `Payment method update link generated.`;
      await ingestActionResult(userId, summary);
      return { success: true, summary, data: { url: session.url } };
    }

    case 'retry_charge': {
      const invoices = await stripe.invoices.list({ customer: stripeCustomerId, status: 'open', limit: 1 });
      if (invoices.data.length === 0) return { success: false, summary: 'No open invoice found to retry.' };
      const invoice = await stripe.invoices.pay(invoices.data[0].id);
      const summary = `Invoice ${invoice.id} payment retried. Status: ${invoice.status}.`;
      await ingestActionResult(userId, summary);
      return { success: true, summary, data: { invoiceId: invoice.id, status: invoice.status } };
    }

    case 'cancel_subscription': {
      const sub = await stripe.subscriptions.cancel(action.subscriptionId);
      const summary = `Subscription ${sub.id} canceled immediately.`;
      await ingestActionResult(userId, summary);
      return { success: true, summary, data: { subscriptionId: sub.id } };
    }
  }
}

async function ingestActionResult(userId: string, summary: string) {
  try {
    const job = await memoryClient.memories.ingest({
      messages: [
        { role: 'user', content: `Agent action executed: ${summary}` },
        { role: 'assistant', content: `Action completed: ${summary} Source: agent_action.` },
      ],
      user_id: userId,
      conv_id: `agent_action_${Date.now()}`,
    });
    // Fire and forget
    memoryClient.memories.jobs.pollUntilDone(job.id).catch(console.error);
  } catch (err) {
    console.error('Failed to ingest action result:', err);
  }
}
