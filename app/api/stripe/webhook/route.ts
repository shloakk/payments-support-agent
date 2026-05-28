import { NextRequest } from 'next/server';
import { stripe } from '@/lib/stripe';
import { memoryClient } from '@/lib/xtrace';
import { stripeToXTraceMessages } from '@/lib/stripe-to-xtrace';
import { config } from '@/lib/config';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  let body: string;
  try {
    body = await req.text();
  } catch {
    console.error('Webhook: failed to read body');
    return new Response('Bad request', { status: 400 });
  }

  const sig = req.headers.get('stripe-signature');
  if (!sig) {
    console.error('Webhook: missing stripe-signature header');
    return new Response('Missing signature', { status: 400 });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, config.stripeWebhookSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err);
    return new Response('Invalid signature', { status: 400 });
  }

  console.log(`Webhook received: ${event.type} (${event.id})`);

  try {
    const payload = stripeToXTraceMessages(event);
    if (!payload) {
      console.log(`Webhook: no mapping for event type ${event.type}, skipping`);
      return new Response('OK', { status: 200 });
    }

    const job = memoryClient.memories.ingest({
      messages: payload.messages,
      user_id: payload.userId,
      conv_id: `webhook_${event.id}`,
    });

    // Fire and forget — do not await pollUntilDone
    Promise.resolve(job)
      .then((j) => {
        console.log(`Webhook: ingestion job started for ${event.type}, job=${j.id}`);
      })
      .catch((err) => {
        console.error(`Webhook: ingestion failed for ${event.type}:`, err);
      });
  } catch (err) {
    // Always return 200 to Stripe even on mapping errors to prevent retries
    console.error(`Webhook: error processing ${event.type}:`, err);
  }

  return new Response('OK', { status: 200 });
}
