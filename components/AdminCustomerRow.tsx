'use client';

import type { StripeCustomerSummary } from '@/lib/types';

const STATUS_STYLES: Record<string, { badge: string; label: string }> = {
  active: { badge: 'bg-green-100 text-green-700', label: 'Active' },
  past_due: { badge: 'bg-red-100 text-red-700', label: 'Past Due' },
  trialing: { badge: 'bg-blue-100 text-blue-700', label: 'Trialing' },
  canceled: { badge: 'bg-gray-100 text-gray-600', label: 'Canceled' },
  unpaid: { badge: 'bg-orange-100 text-orange-700', label: 'Unpaid' },
  incomplete: { badge: 'bg-yellow-100 text-yellow-700', label: 'Incomplete' },
  unknown: { badge: 'bg-gray-100 text-gray-500', label: 'Unknown' },
  error: { badge: 'bg-red-100 text-red-600', label: 'Error' },
};

function formatRelative(isoDate?: string): string {
  if (!isoDate) return '—';
  const diff = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function AdminCustomerRow({
  customer,
  selected,
  onClick,
}: {
  customer: StripeCustomerSummary;
  selected: boolean;
  onClick: () => void;
}) {
  const status = STATUS_STYLES[customer.subscriptionStatus] ?? STATUS_STYLES['unknown'];

  return (
    <button
      onClick={onClick}
      className={`w-full rounded-lg p-3 text-left transition-all border ${
        selected
          ? 'border-indigo-300 bg-indigo-50 shadow-sm'
          : 'border-transparent hover:border-gray-200 hover:bg-gray-50'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
            {customer.name.split(' ').map((n) => n[0]).join('')}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-900">{customer.name}</p>
            <p className="truncate text-xs text-gray-500">{customer.email}</p>
          </div>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${status.badge}`}>
          {status.label}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-gray-400">
        <span>{customer.factCount} facts</span>
        {customer.lastEventType && (
          <>
            <span>·</span>
            <span className="truncate">{customer.lastEventType.replace(/\./g, ' ')}</span>
            <span>·</span>
            <span>{formatRelative(customer.lastEventDate)}</span>
          </>
        )}
      </div>
    </button>
  );
}
