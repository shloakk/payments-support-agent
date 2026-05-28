import 'dotenv/config';
import Stripe from 'stripe';
import { MemoryClient } from '@xtraceai/memory';
import fs from 'fs';
import path from 'path';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-05-27.dahlia' });
const memoryClient = new MemoryClient({
  apiKey: process.env.XTRACE_API_KEY!,
  orgId: process.env.XTRACE_ORG_ID!,
});

const IDS_FILE = path.join(process.cwd(), 'stripe-ids.json');
const FORCE = process.argv.includes('--force');

type StripeIds = Record<string, string>;

function loadIds(): StripeIds {
  try {
    return JSON.parse(fs.readFileSync(IDS_FILE, 'utf-8')) as StripeIds;
  } catch {
    return {};
  }
}

function saveIds(ids: StripeIds) {
  fs.writeFileSync(IDS_FILE, JSON.stringify(ids, null, 2));
}

type DemoUserConfig = {
  userId: string;
  name: string;
  email: string;
  scenario: string;
  buildMessages: (customerId: string, subscriptionId?: string) => Array<{ role: 'user' | 'assistant'; content: string }>;
};

const DEMO_USERS: DemoUserConfig[] = [
  {
    userId: 'user_alice',
    name: 'Alice Chen',
    email: 'alice@demo.xtrace.test',
    scenario: 'Premium plan · card declined · open dispute',
    buildMessages: (customerId, subscriptionId) => [
      {
        role: 'user',
        content: `I am Alice Chen, customer ${customerId}. I am on the Premium plan at $29.99 per month. My subscription ${subscriptionId ?? ''} is active. My next billing date is June 25, 2026. I have been a customer for 14 months.`,
      },
      {
        role: 'assistant',
        content: `Alice Chen. Customer ID: ${customerId}. Premium plan, $29.99/month, active. Subscription: ${subscriptionId ?? 'N/A'}. Next billing June 25. Account age 14 months.`,
      },
      {
        role: 'user',
        content: `My last charge of $29.99 on May 25, 2026 failed with decline code insufficient_funds. The card had insufficient funds. The charge before that on April 25, 2026 for $29.99 succeeded.`,
      },
      {
        role: 'assistant',
        content: `Last charge: $29.99, May 25, failed (insufficient_funds). The card had insufficient funds. Prior charge: $29.99, April 25, succeeded.`,
      },
      {
        role: 'user',
        content: `I have an open dispute on a $89 charge. Reason: item not received. Status: needs_response.`,
      },
      {
        role: 'assistant',
        content: `Open dispute: $89, item not received, needs_response.`,
      },
      {
        role: 'user',
        content: `A partial refund of $12.50 was issued on May 13, 2026 due to a billing error.`,
      },
      {
        role: 'assistant',
        content: `Partial refund: $12.50, issued May 13, reason: billing error.`,
      },
      {
        role: 'user',
        content: `My payment method is now a Visa card ending in 4242, expiry 03/27. It is verified.`,
      },
      {
        role: 'assistant',
        content: `Payment method: Visa ending 4242, exp 03/27, verified.`,
      },
      {
        role: 'user',
        content: `I have contacted support 2 times before. Most recent contact was May 21, 2026, about a billing question. Issue was resolved.`,
      },
      {
        role: 'assistant',
        content: `Prior support contacts: 2. Last contact: May 21, billing question, resolved.`,
      },
    ],
  },
  {
    userId: 'user_bob',
    name: 'Bob Martinez',
    email: 'bob@demo.xtrace.test',
    scenario: 'Basic plan past_due · updated payment method',
    buildMessages: (customerId, subscriptionId) => [
      {
        role: 'user',
        content: `I am Bob Martinez, customer ${customerId}. I am on the Basic plan at $9.99 per month. My subscription ${subscriptionId ?? ''} is past_due. I have been a customer for 6 months.`,
      },
      {
        role: 'assistant',
        content: `Bob Martinez. Customer ID: ${customerId}. Basic plan, $9.99/month, past_due. Subscription: ${subscriptionId ?? 'N/A'}. Account age 6 months.`,
      },
      {
        role: 'user',
        content: `My most recent charge of $9.99 on May 18, 2026 failed with decline code card_declined. The card was declined by the issuing bank. A prior attempt on May 15 failed with do_not_honor.`,
      },
      {
        role: 'assistant',
        content: `Last charge: $9.99, May 18, failed (card_declined). Prior attempt May 15 failed (do_not_honor). Account is past_due.`,
      },
      {
        role: 'user',
        content: `I recently updated my payment method to a Mastercard ending in 5555, expiry 08/27. The update was made on May 22, 2026.`,
      },
      {
        role: 'assistant',
        content: `Payment method updated May 22: Mastercard ending 5555, exp 08/27.`,
      },
      {
        role: 'user',
        content: `I have contacted support once before on May 20, 2026, about the declined payment. I was told to update my payment method.`,
      },
      {
        role: 'assistant',
        content: `Prior support contact: 1. Last contact May 20, declined payment, advised to update method.`,
      },
    ],
  },
  {
    userId: 'user_carol',
    name: 'Carol Kim',
    email: 'carol@demo.xtrace.test',
    scenario: 'Free trial expiring · first charge failed',
    buildMessages: (customerId, subscriptionId) => [
      {
        role: 'user',
        content: `I am Carol Kim, customer ${customerId}. I am on a free trial that expires on June 5, 2026. My subscription ${subscriptionId ?? ''} is trialing.`,
      },
      {
        role: 'assistant',
        content: `Carol Kim. Customer ID: ${customerId}. Free trial, expires June 5, 2026. Subscription: ${subscriptionId ?? 'N/A'}. Status: trialing.`,
      },
      {
        role: 'user',
        content: `My first charge attempt of $19.99 on May 27, 2026 failed with decline code insufficient_funds. The card had insufficient funds.`,
      },
      {
        role: 'assistant',
        content: `First charge failed: $19.99, May 27, insufficient_funds.`,
      },
      {
        role: 'user',
        content: `My payment method is an Amex card ending in 0005, expiry 09/28. It was added on May 26, 2026.`,
      },
      {
        role: 'assistant',
        content: `Payment method: Amex ending 0005, exp 09/28, added May 26.`,
      },
      {
        role: 'user',
        content: `I have not contacted support before. This is my first interaction.`,
      },
      {
        role: 'assistant',
        content: `No prior support contacts. First-time customer on trial.`,
      },
    ],
  },
];

async function createOrRetrieveCustomer(user: DemoUserConfig, existingIds: StripeIds): Promise<string> {
  if (existingIds[user.userId] && !FORCE) {
    console.log(`  → ${user.userId}: existing customer ${existingIds[user.userId]} (skip creation)`);
    return existingIds[user.userId];
  }

  const customer = await stripe.customers.create({
    name: user.name,
    email: user.email,
    metadata: {
      demo_user_id: user.userId,
      demo: 'true',
    },
  });

  console.log(`  → ${user.userId}: created ${customer.id}`);
  return customer.id;
}

async function seedUser(user: DemoUserConfig, stripeCustomerId: string): Promise<number> {
  // Try to get a subscription for context
  let subscriptionId: string | undefined;
  try {
    const subs = await stripe.subscriptions.list({ customer: stripeCustomerId, limit: 1 });
    subscriptionId = subs.data[0]?.id;
  } catch {
    // ignore
  }

  const messages = user.buildMessages(stripeCustomerId, subscriptionId);

  const job = await memoryClient.memories.ingest({
    messages,
    user_id: user.userId,
    conv_id: FORCE ? `seed_initial_${Date.now()}` : 'seed_initial',
  });

  const done = await memoryClient.memories.jobs.pollUntilDone(job.id);
  return (done as unknown as { result?: { memories_created?: number } }).result?.memories_created ?? 0;
}

async function main() {
  console.log('🌱 Seeding Stripe test customers and XTrace memory...\n');

  const existingIds = loadIds();
  const updatedIds: StripeIds = { ...existingIds };
  const results: Array<{ userId: string; customerId: string; factsCreated: number }> = [];

  for (const user of DEMO_USERS) {
    console.log(`Processing ${user.name} (${user.userId})...`);

    const customerId = await createOrRetrieveCustomer(user, existingIds);
    updatedIds[user.userId] = customerId;

    let factsCreated = 0;
    if (!existingIds[user.userId] || FORCE) {
      factsCreated = await seedUser(user, customerId);
      console.log(`  → XTrace: ${factsCreated} facts ingested`);
    } else {
      console.log(`  → XTrace: skipped (already seeded, use --force to re-seed)`);
    }

    results.push({ userId: user.userId, customerId, factsCreated });
    console.log();
  }

  saveIds(updatedIds);
  console.log('stripe-ids.json updated.\n');

  // Summary table
  console.log('Summary:');
  console.log('─'.repeat(60));
  for (const r of results) {
    console.log(`${r.userId.padEnd(15)} → ${r.customerId.padEnd(20)} → ${r.factsCreated} facts`);
  }
  console.log('─'.repeat(60));
  console.log('\n✅ Done. Run the Stripe CLI to start receiving webhooks:');
  console.log('   stripe listen --forward-to localhost:3000/api/stripe/webhook');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
