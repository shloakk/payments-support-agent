import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '../.env.local') });

import { MemoryClient } from '@xtraceai/memory';

const SEEDED_FLAG = path.join(__dirname, '../.seeded_users.json');

const client = new MemoryClient({
  apiKey: process.env.XTRACE_API_KEY!,
  orgId: process.env.XTRACE_ORG_ID!,
});

type SeededRecord = Record<string, boolean>;

function loadSeeded(): SeededRecord {
  if (fs.existsSync(SEEDED_FLAG)) {
    return JSON.parse(fs.readFileSync(SEEDED_FLAG, 'utf-8')) as SeededRecord;
  }
  return {};
}

function markSeeded(userId: string) {
  const record = loadSeeded();
  record[userId] = true;
  fs.writeFileSync(SEEDED_FLAG, JSON.stringify(record, null, 2));
}

async function seedUser(userId: string, messages: { role: 'user' | 'assistant'; content: string }[]) {
  const already = loadSeeded();
  if (already[userId]) {
    console.log(`  ${userId}: already seeded, skipping.`);
    return;
  }

  const job = await client.memories.ingest({
    messages,
    user_id: userId,
    conv_id: 'seed_initial',
  });

  const done = await client.memories.jobs.pollUntilDone(job.id);
  console.log(`  ${userId}: seeded — ${done.result?.memories_created.length ?? '?'} facts created`);
  markSeeded(userId);
}

const aliceMessages: { role: 'user' | 'assistant'; content: string }[] = [
  {
    role: 'user',
    content:
      'I am Alice Chen on the Premium plan at $29.99 per month. My subscription is active. My next billing date is June 25, 2026. I have been a customer for 14 months.',
  },
  {
    role: 'assistant',
    content:
      'Alice Chen. Premium plan, $29.99/month, active. Next billing June 25, 2026. Account age 14 months.',
  },
  {
    role: 'user',
    content:
      'My last charge of $29.99 on May 25, 2026 failed with decline code insufficient_funds. The charge before that on April 25, 2026 for $29.99 succeeded. The charge before that on March 25, 2026 for $29.99 also succeeded.',
  },
  {
    role: 'assistant',
    content:
      'Last charge: $29.99, May 25 2026, failed (insufficient_funds). Prior charge: $29.99, April 25 2026, succeeded. Prior charge: $29.99, March 25 2026, succeeded.',
  },
  {
    role: 'user',
    content:
      'I have an open dispute on an $89 charge from May 20, 2026. Reason: item not received. Status: under review.',
  },
  {
    role: 'assistant',
    content: 'Open dispute: $89, May 20 2026, item not received, under review.',
  },
  {
    role: 'user',
    content:
      'A partial refund of $12.50 was issued to my account on May 13, 2026 due to a billing error.',
  },
  {
    role: 'assistant',
    content: 'Partial refund: $12.50, issued May 13 2026, reason: billing error.',
  },
  {
    role: 'user',
    content:
      'My payment method is a Visa card ending in 4242, expiry 03/27. It is verified.',
  },
  {
    role: 'assistant',
    content: 'Payment method: Visa ending 4242, exp 03/27, verified.',
  },
  {
    role: 'user',
    content:
      'I have contacted support 2 times before. Most recent contact was May 21, 2026, about a billing question. Issue was resolved.',
  },
  {
    role: 'assistant',
    content: 'Prior support contacts: 2. Last contact: May 21 2026, billing question, resolved.',
  },
];

const bobMessages: { role: 'user' | 'assistant'; content: string }[] = [
  {
    role: 'user',
    content:
      'I am Bob Martinez on the Basic plan at $9.99 per month. My subscription status is past_due. My next billing date is June 10, 2026. I have been a customer for 7 months.',
  },
  {
    role: 'assistant',
    content:
      'Bob Martinez. Basic plan, $9.99/month, past_due. Next billing June 10 2026. Account age 7 months.',
  },
  {
    role: 'user',
    content:
      'My last charge of $9.99 on May 10, 2026 failed with decline code do_not_honor. The charge before that on April 10, 2026 for $9.99 failed with decline code card_declined. The charge before that on March 10, 2026 for $9.99 succeeded.',
  },
  {
    role: 'assistant',
    content:
      'Last charge: $9.99, May 10 2026, failed (do_not_honor). Prior charge: $9.99, April 10 2026, failed (card_declined). Prior charge: $9.99, March 10 2026, succeeded.',
  },
  {
    role: 'user',
    content:
      'I recently updated my payment method to a Mastercard ending in 5555, expiry 08/28. It is pending verification.',
  },
  {
    role: 'assistant',
    content: 'Payment method updated: Mastercard ending 5555, exp 08/28, pending verification.',
  },
  {
    role: 'user',
    content:
      'I have a refund pending for $9.99 from May 15, 2026. It was issued due to a duplicate charge.',
  },
  {
    role: 'assistant',
    content: 'Refund pending: $9.99, issued May 15 2026, reason: duplicate charge.',
  },
  {
    role: 'user',
    content:
      'I have contacted support 1 time before. Most recent contact was May 12, 2026, about a failed charge. Issue was partially resolved.',
  },
  {
    role: 'assistant',
    content: 'Prior support contacts: 1. Last contact: May 12 2026, failed charge, partially resolved.',
  },
];

const carolMessages: { role: 'user' | 'assistant'; content: string }[] = [
  {
    role: 'user',
    content:
      'I am Carol Kim on the Free Trial. My trial expires on June 2, 2026, which is in 5 days. After the trial I will be billed $14.99 per month for the Starter plan. I have been a customer for 1 month.',
  },
  {
    role: 'assistant',
    content:
      'Carol Kim. Free trial, expires June 2 2026 (5 days remaining). Post-trial plan: Starter, $14.99/month. Account age 1 month.',
  },
  {
    role: 'user',
    content:
      'My first charge attempt of $14.99 on May 27, 2026 failed with a card verification error. No prior successful charges.',
  },
  {
    role: 'assistant',
    content:
      'First charge: $14.99, May 27 2026, failed (card verification error). No prior successful charges.',
  },
  {
    role: 'user',
    content:
      'My payment method is an Amex card ending in 3782, expiry 11/26. Verification is pending.',
  },
  {
    role: 'assistant',
    content: 'Payment method: Amex ending 3782, exp 11/26, verification pending.',
  },
  {
    role: 'user',
    content: 'I have never contacted support before.',
  },
  {
    role: 'assistant',
    content: 'Prior support contacts: 0. No prior support history.',
  },
];

async function main() {
  console.log('Seeding XTrace demo users...\n');

  await seedUser('user_alice', aliceMessages);
  await seedUser('user_bob', bobMessages);
  await seedUser('user_carol', carolMessages);

  console.log('\nAll users seeded successfully.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
