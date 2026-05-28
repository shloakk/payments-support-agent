import { NextRequest, NextResponse } from 'next/server';
import { memoryClient } from '@/lib/xtrace';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const { userId, issueSummary, resolutionSummary } = (await req.json()) as {
      userId: string;
      issueSummary: string;
      resolutionSummary: string;
    };

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    const job = await memoryClient.memories.ingest({
      messages: [
        { role: 'user', content: issueSummary },
        { role: 'assistant', content: resolutionSummary },
      ],
      user_id: userId,
      conv_id: `conv_${Date.now()}`,
    });

    await memoryClient.memories.jobs.pollUntilDone(job.id);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Ingest route error:', err);
    return NextResponse.json(
      { error: 'Failed to ingest conversation summary.' },
      { status: 500 }
    );
  }
}
