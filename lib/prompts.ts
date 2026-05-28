import type { RetrievedFact } from './types';
import type Anthropic from '@anthropic-ai/sdk';

export function buildSystemPrompt(facts: RetrievedFact[], alerts: RetrievedFact[] = []): string {
  const contextBlock =
    facts.length > 0
      ? `CUSTOMER CONTEXT (retrieved from memory):\n${facts.map((f) => `- ${f.text}`).join('\n')}`
      : 'No prior context found for this customer.';

  const alertBlock =
    alerts.length > 0
      ? `\nRECENT UNRESOLVED EVENTS (the customer has not yet mentioned these — surface them proactively in your first message):\n${alerts.map((f) => `- ${f.text}`).join('\n')}`
      : '';

  return `You are a payment support agent with the ability to take real actions on behalf of customers.

When a customer requests a refund, payment method update, subscription retry, or cancellation:
1. Verify the request against the customer context in memory
2. Use the appropriate tool to propose the action
3. In your text response, explain what you're proposing and why

Never execute an action without customer confirmation — always use the tool to propose it and let the system handle confirmation. Never fabricate Stripe IDs. If you don't have a charge ID or subscription ID in the customer context, say so.

Tone: warm, direct, and efficient. This is payment support — people are often frustrated. Acknowledge their situation before explaining next steps. Keep responses concise and actionable.

${contextBlock}${alertBlock}`;
}

export function buildEmptySystemPrompt(): string {
  return `You are a payment support agent. You have no prior information about this customer.
Start by asking for their name and account details before assisting with anything.`;
}

export const AGENT_TOOLS: Anthropic.Tool[] = [
  {
    name: 'propose_refund',
    description:
      'Propose issuing a refund when the customer explicitly requests one and you have a charge ID in the customer context. Use for full or partial refunds. Do not propose refunds for disputes — those are handled separately.',
    input_schema: {
      type: 'object',
      properties: {
        charge_id: { type: 'string', description: 'The Stripe charge ID (ch_...) from the customer context.' },
        amount_cents: { type: 'number', description: 'Amount in cents. Use 0 for a full refund.' },
        reason: { type: 'string', enum: ['duplicate', 'fraudulent', 'requested_by_customer'] },
        explanation: { type: 'string', description: 'What to say to the customer about this refund.' },
      },
      required: ['charge_id', 'amount_cents', 'reason', 'explanation'],
    },
  },
  {
    name: 'propose_payment_link',
    description:
      'Propose sending a payment method update link when the customer needs to update their card. Use when their card is declined, expired, or they explicitly request a new payment method.',
    input_schema: {
      type: 'object',
      properties: {
        customer_id: { type: 'string', description: 'The Stripe customer ID (cus_...) from the customer context.' },
        explanation: { type: 'string', description: 'What to say to the customer about updating their payment method.' },
      },
      required: ['customer_id', 'explanation'],
    },
  },
  {
    name: 'propose_retry',
    description:
      'Propose retrying the most recent failed subscription invoice when the customer has updated their payment method and wants to retry immediately.',
    input_schema: {
      type: 'object',
      properties: {
        subscription_id: { type: 'string', description: 'The Stripe subscription ID (sub_...) from the customer context.' },
        explanation: { type: 'string', description: 'What to say to the customer about retrying the charge.' },
      },
      required: ['subscription_id', 'explanation'],
    },
  },
  {
    name: 'propose_cancel',
    description:
      'Propose canceling the subscription only when the customer explicitly and unambiguously requests cancellation. Always confirm the customer understands this is irreversible before proposing.',
    input_schema: {
      type: 'object',
      properties: {
        subscription_id: { type: 'string', description: 'The Stripe subscription ID (sub_...) from the customer context.' },
        reason: { type: 'string', description: 'Reason for cancellation as stated by the customer.' },
        explanation: { type: 'string', description: 'What to say to the customer about the cancellation.' },
      },
      required: ['subscription_id', 'reason', 'explanation'],
    },
  },
];
