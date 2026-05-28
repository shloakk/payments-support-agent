'use client';

import type { RetrievedFact } from '@/lib/types';

export default function ProactiveAlert({ alerts }: { alerts: RetrievedFact[] }) {
  if (alerts.length === 0) return null;

  return (
    <div className="mx-0 mb-3 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
      <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 text-white text-xs font-bold">
        !
      </div>
      <div>
        <p className="text-sm font-semibold text-amber-800">Recent account activity detected</p>
        <p className="mt-0.5 text-xs text-amber-700">
          I noticed a recent issue with your account. I&apos;ll address it in my first message.
        </p>
      </div>
    </div>
  );
}
