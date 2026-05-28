import { NextRequest, NextResponse } from 'next/server';
import { checkEligibility, executeAction } from '@/lib/actions';
import type { AgentAction } from '@/lib/types';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';

function getStripeCustomerId(userId: string): string | null {
  try {
    const p = path.join(process.cwd(), 'stripe-ids.json');
    const ids = JSON.parse(fs.readFileSync(p, 'utf-8')) as Record<string, string>;
    return ids[userId] ?? null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const { action, userId } = (await req.json()) as { action: AgentAction; userId: string };

    if (!action || !userId) {
      return NextResponse.json({ error: 'action and userId are required' }, { status: 400 });
    }

    const stripeCustomerId = getStripeCustomerId(userId);
    if (!stripeCustomerId) {
      return NextResponse.json({ error: 'Stripe customer not found for this user' }, { status: 404 });
    }

    const eligibility = await checkEligibility(action, stripeCustomerId);
    if (!eligibility.eligible) {
      return NextResponse.json({ error: eligibility.reason }, { status: 422 });
    }

    const result = await executeAction(action, userId, stripeCustomerId);

    return NextResponse.json(result);
  } catch (err) {
    console.error('Action route error:', err);
    return NextResponse.json({ error: 'Failed to execute action.' }, { status: 500 });
  }
}
