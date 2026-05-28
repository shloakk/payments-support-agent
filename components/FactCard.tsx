'use client';

import type { RetrievedFact } from '@/lib/types';

const TYPE_STYLES: Record<RetrievedFact['type'], { bg: string; border: string; badge: string; label: string }> = {
  subscription: {
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    badge: 'bg-blue-100 text-blue-700',
    label: 'Subscription',
  },
  charge: {
    bg: 'bg-yellow-50',
    border: 'border-yellow-200',
    badge: 'bg-yellow-100 text-yellow-700',
    label: 'Charge',
  },
  dispute: {
    bg: 'bg-red-50',
    border: 'border-red-200',
    badge: 'bg-red-100 text-red-700',
    label: 'Dispute',
  },
  refund: {
    bg: 'bg-green-50',
    border: 'border-green-200',
    badge: 'bg-green-100 text-green-700',
    label: 'Refund',
  },
  action: {
    bg: 'bg-purple-50',
    border: 'border-purple-200',
    badge: 'bg-purple-100 text-purple-700',
    label: 'Agent Action',
  },
  support: {
    bg: 'bg-gray-50',
    border: 'border-gray-200',
    badge: 'bg-gray-100 text-gray-600',
    label: 'Support',
  },
  other: {
    bg: 'bg-gray-50',
    border: 'border-gray-200',
    badge: 'bg-gray-100 text-gray-600',
    label: 'Other',
  },
};

export default function FactCard({ fact }: { fact: RetrievedFact }) {
  const styles = TYPE_STYLES[fact.type];
  const pct = Math.round(fact.score * 100);

  return (
    <div className={`rounded-lg border p-3 ${styles.bg} ${styles.border}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-gray-800 leading-snug flex-1">{fact.text}</p>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${styles.badge}`}>
            {styles.label}
          </span>
          <span className="text-xs text-gray-500">{pct}%</span>
        </div>
      </div>
    </div>
  );
}
