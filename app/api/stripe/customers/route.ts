import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { memoryClient } from '@/lib/xtrace';
import { DEMO_USERS } from '@/lib/types';
import type { StripeCustomerSummary } from '@/lib/types';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function loadStripeIds(): Record<string, string> {
  try {
    const p = path.join(process.cwd(), 'stripe-ids.json');
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as Record<string, string>;
  } catch {
    return {};
  }
}

export async function GET() {
  try {
    const stripeIds = loadStripeIds();
    const summaries: StripeCustomerSummary[] = [];

    for (const user of DEMO_USERS) {
      const stripeCustomerId = stripeIds[user.id];
      if (!stripeCustomerId) continue;

      let subscriptionStatus = 'unknown';
      let lastEventType: string | undefined;
      let lastEventDate: string | undefined;

      try {
        const [subscriptions, events, memoryResult] = await Promise.all([
          stripe.subscriptions.list({ customer: stripeCustomerId, limit: 1 }),
          stripe.events.list({ limit: 5 }),
          memoryClient.memories.search({
            query: 'subscription charge payment',
            filters: { user_id: user.id },
            limit: 50,
          }),
        ]);

        if (subscriptions.data.length > 0) {
          subscriptionStatus = subscriptions.data[0].status;
        }

        // Find the most recent event for this customer
        const customerEvents = events.data.filter((e) => {
          const obj = e.data.object as unknown as Record<string, unknown>;
          return obj.customer === stripeCustomerId;
        });
        if (customerEvents.length > 0) {
          lastEventType = customerEvents[0].type;
          lastEventDate = new Date(customerEvents[0].created * 1000).toISOString();
        }

        const factCount = memoryResult.data?.length ?? 0;

        summaries.push({
          userId: user.id,
          name: user.name,
          email: `${user.id.replace('user_', '')}@demo.xtrace.test`,
          stripeCustomerId,
          subscriptionStatus,
          factCount,
          lastEventType,
          lastEventDate,
        });
      } catch (err) {
        console.error(`Failed to fetch data for ${user.id}:`, err);
        summaries.push({
          userId: user.id,
          name: user.name,
          email: `${user.id.replace('user_', '')}@demo.xtrace.test`,
          stripeCustomerId,
          subscriptionStatus: 'error',
          factCount: 0,
        });
      }
    }

    // Also fetch recent events across all demo customers
    let recentEvents: Array<{
      id: string;
      type: string;
      created: number;
      customerId: string;
      customerName: string;
      amount?: number;
    }> = [];

    try {
      const events = await stripe.events.list({ limit: 20 });
      recentEvents = events.data
        .map((e) => {
          const obj = e.data.object as unknown as Record<string, unknown>;
          const customerId = typeof obj.customer === 'string' ? obj.customer : null;
          if (!customerId) return null;
          const user = DEMO_USERS.find((u) => stripeIds[u.id] === customerId);
          if (!user) return null;
          const amount =
            typeof obj.amount === 'number'
              ? obj.amount
              : typeof obj.amount_due === 'number'
              ? obj.amount_due
              : undefined;
          return {
            id: e.id,
            type: e.type,
            created: e.created,
            customerId,
            customerName: user.name,
            amount,
          };
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);
    } catch (err) {
      console.error('Failed to fetch recent events:', err);
    }

    return NextResponse.json({ customers: summaries, recentEvents });
  } catch (err) {
    console.error('Customers route error:', err);
    return NextResponse.json({ error: 'Failed to fetch customer data.' }, { status: 500 });
  }
}
