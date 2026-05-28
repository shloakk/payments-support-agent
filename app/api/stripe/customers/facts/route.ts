import { NextRequest, NextResponse } from 'next/server';
import { memoryClient } from '@/lib/xtrace';
import { inferFactType } from '@/lib/types';
import type { RetrievedFact } from '@/lib/types';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId) {
    return NextResponse.json({ error: 'userId is required' }, { status: 400 });
  }

  try {
    const results = await memoryClient.memories.search({
      query: 'subscription charge payment dispute refund support',
      filters: { user_id: userId },
      limit: 50,
    });

    const facts: RetrievedFact[] = (results.data ?? []).map((m) => ({
      id: m.id,
      text: m.text ?? '',
      score: m.score ?? 0,
      type: inferFactType(m.text ?? ''),
    }));

    return NextResponse.json({ facts });
  } catch (err) {
    console.error('Facts route error:', err);
    return NextResponse.json({ error: 'Failed to fetch facts.' }, { status: 500 });
  }
}
