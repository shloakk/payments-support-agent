'use client';

import { useState } from 'react';
import type { ProposedAction, ActionResult } from '@/lib/types';

const ACTION_META: Record<
  string,
  { icon: string; label: string; color: string; bgColor: string; borderColor: string }
> = {
  refund: {
    icon: '↩',
    label: 'Issue Refund',
    color: 'text-green-700',
    bgColor: 'bg-green-50',
    borderColor: 'border-green-200',
  },
  payment_link: {
    icon: '🔗',
    label: 'Update Payment Method',
    color: 'text-blue-700',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200',
  },
  retry_charge: {
    icon: '↻',
    label: 'Retry Charge',
    color: 'text-yellow-700',
    bgColor: 'bg-yellow-50',
    borderColor: 'border-yellow-200',
  },
  cancel_subscription: {
    icon: '✕',
    label: 'Cancel Subscription',
    color: 'text-red-700',
    bgColor: 'bg-red-50',
    borderColor: 'border-red-200',
  },
};

function describeAction(action: ProposedAction['action']): string {
  switch (action.type) {
    case 'refund':
      return action.amount > 0
        ? `Issue a $${(action.amount / 100).toFixed(2)} refund on charge ${action.chargeId} (reason: ${action.reason})`
        : `Issue a full refund on charge ${action.chargeId} (reason: ${action.reason})`;
    case 'payment_link':
      return `Generate a Stripe billing portal link for this customer to update their payment method`;
    case 'retry_charge':
      return `Retry the most recent open invoice payment for subscription ${action.subscriptionId}`;
    case 'cancel_subscription':
      return `Cancel subscription ${action.subscriptionId} immediately (no refund for current period)`;
  }
}

export default function ActionCard({
  proposed,
  onConfirm,
  onCancel,
}: {
  proposed: ProposedAction;
  onConfirm: (result: ActionResult) => void;
  onCancel: () => void;
}) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const meta = ACTION_META[proposed.action.type] ?? ACTION_META['refund'];
  const isCancelAction = proposed.action.type === 'cancel_subscription';

  async function handleConfirm() {
    setStatus('loading');
    setErrorMsg('');
    try {
      const res = await fetch('/api/stripe/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: proposed.action, userId: proposed.userId }),
      });
      const data = (await res.json()) as ActionResult & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Action failed');
        setStatus('error');
        return;
      }
      onConfirm(data);
    } catch {
      setErrorMsg('Network error — please try again');
      setStatus('error');
    }
  }

  const explanation =
    'explanation' in proposed.action ? (proposed.action as { explanation: string }).explanation : '';

  return (
    <div className={`my-3 rounded-xl border-2 ${meta.borderColor} ${meta.bgColor} p-4 shadow-sm`}>
      <div className="flex items-start gap-3">
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg ${meta.bgColor} border ${meta.borderColor}`}>
          {meta.icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-semibold ${meta.color}`}>{meta.label}</p>
          {explanation && (
            <p className="mt-1 text-sm text-gray-700">{explanation}</p>
          )}
          <p className="mt-1.5 rounded bg-white/60 px-3 py-2 text-xs text-gray-600 font-mono border border-gray-100">
            {describeAction(proposed.action)}
          </p>
          {isCancelAction && (
            <p className="mt-2 text-xs font-medium text-red-600">
              ⚠ This will cancel immediately with no refund for the current billing period.
            </p>
          )}
          {errorMsg && (
            <p className="mt-2 text-xs font-medium text-red-600">{errorMsg}</p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              onClick={handleConfirm}
              disabled={status === 'loading'}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all disabled:opacity-50 ${
                isCancelAction
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
              }`}
            >
              {status === 'loading' ? 'Processing…' : 'Confirm'}
            </button>
            <button
              onClick={onCancel}
              disabled={status === 'loading'}
              className="flex-1 rounded-lg border border-gray-200 bg-white py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
