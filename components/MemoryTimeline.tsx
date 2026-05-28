'use client';

import type { RetrievedFact } from '@/lib/types';

const TYPE_STYLES: Record<
  string,
  { border: string; badge: string; label: string; dot: string }
> = {
  subscription: { border: 'border-blue-400', badge: 'bg-blue-100 text-blue-700', label: 'Subscription', dot: 'bg-blue-400' },
  charge: { border: 'border-yellow-400', badge: 'bg-yellow-100 text-yellow-700', label: 'Charge', dot: 'bg-yellow-400' },
  dispute: { border: 'border-red-400', badge: 'bg-red-100 text-red-700', label: 'Dispute', dot: 'bg-red-400' },
  refund: { border: 'border-green-400', badge: 'bg-green-100 text-green-700', label: 'Refund', dot: 'bg-green-400' },
  action: { border: 'border-purple-400', badge: 'bg-purple-100 text-purple-700', label: 'Agent Action', dot: 'bg-purple-400' },
  support: { border: 'border-gray-300', badge: 'bg-gray-100 text-gray-600', label: 'Support', dot: 'bg-gray-400' },
  other: { border: 'border-gray-200', badge: 'bg-gray-100 text-gray-500', label: 'Other', dot: 'bg-gray-300' },
};

function inferSource(text: string): string {
  const t = text.toLowerCase();
  if (t.includes('agent action') || t.includes('action completed') || t.includes('action executed')) return 'Agent Action';
  if (t.includes('webhook') || t.includes('stripe event')) return 'Stripe Event';
  if (t.includes('support contact') || t.includes('contacted support')) return 'Support Contact';
  return 'Seeded';
}

export default function MemoryTimeline({ facts }: { facts: RetrievedFact[] }) {
  if (facts.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50">
            <svg className="h-6 w-6 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          </div>
          <p className="text-sm font-medium text-gray-500">Waiting for first message</p>
          <p className="mt-1 text-xs text-gray-400">Facts will appear after you send a message.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-0">
      {facts.map((fact, i) => {
        const styles = TYPE_STYLES[fact.type] ?? TYPE_STYLES['other'];
        const source = inferSource(fact.text);
        const pct = Math.round((fact.score ?? 0) * 100);
        const isLast = i === facts.length - 1;

        return (
          <div key={fact.id} className="flex gap-3">
            {/* Timeline spine */}
            <div className="flex flex-col items-center">
              <div className={`mt-2.5 h-2.5 w-2.5 shrink-0 rounded-full ${styles.dot}`} />
              {!isLast && <div className="mt-1 w-0.5 flex-1 bg-gray-100" />}
            </div>

            {/* Fact card */}
            <div className={`mb-3 flex-1 rounded-lg border-l-2 ${styles.border} bg-white px-3 py-2.5 shadow-xs`}>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles.badge}`}>
                    {styles.label}
                  </span>
                  <span className="text-xs text-gray-400">{source}</span>
                </div>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">
                  {pct}%
                </span>
              </div>
              <p className="mt-1.5 text-sm text-gray-800 leading-snug">{fact.text}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
