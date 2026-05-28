'use client';

import { useState } from 'react';
import type { RetrievedFact } from '@/lib/types';
import MemoryTimeline from './MemoryTimeline';

export default function MemoryPanel({
  facts,
  memoryEnabled,
  userId,
  messages,
}: {
  facts: RetrievedFact[];
  memoryEnabled: boolean;
  userId: string;
  messages: { role: string; content: string }[];
}) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');

  async function handleResolve() {
    if (messages.length === 0) return;
    setStatus('loading');

    const userMessages = messages.filter((m) => m.role === 'user').map((m) => m.content).join(' | ');
    const assistantMessages = messages.filter((m) => m.role === 'assistant').map((m) => m.content).join(' | ');

    try {
      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          issueSummary: `Customer contacted support. Customer messages: ${userMessages}`,
          resolutionSummary: `Support agent responses: ${assistantMessages}`,
        }),
      });

      if (!res.ok) throw new Error('Ingest failed');
      setStatus('done');
      setTimeout(() => setStatus('idle'), 4000);
    } catch {
      setStatus('error');
      setTimeout(() => setStatus('idle'), 4000);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-gray-200 px-6 py-4">
        <h2 className="text-sm font-semibold text-gray-900">What the agent knows</h2>
        <p className="mt-0.5 text-xs text-gray-500">
          {memoryEnabled
            ? `${facts.length} fact${facts.length !== 1 ? 's' : ''} retrieved from XTrace`
            : 'Memory is disabled'}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {!memoryEnabled ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100">
                <svg className="h-6 w-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-sm font-medium text-gray-500">Memory is disabled</p>
              <p className="mt-1 text-xs text-gray-400">The agent is operating without customer context.</p>
            </div>
          </div>
        ) : (
          <MemoryTimeline facts={facts} />
        )}
      </div>

      {memoryEnabled && messages.length > 0 && (
        <div className="border-t border-gray-200 px-4 py-4">
          <button
            onClick={handleResolve}
            disabled={status === 'loading'}
            className={`w-full rounded-lg px-4 py-2.5 text-sm font-medium transition-all ${
              status === 'done'
                ? 'bg-green-100 text-green-700'
                : status === 'error'
                ? 'bg-red-100 text-red-700'
                : status === 'loading'
                ? 'cursor-not-allowed bg-gray-100 text-gray-400'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {status === 'loading'
              ? 'Saving to memory...'
              : status === 'done'
              ? 'Resolution saved'
              : status === 'error'
              ? 'Save failed — retry?'
              : 'Mark Resolved'}
          </button>
          {status === 'done' && (
            <p className="mt-2 text-center text-xs text-green-600">
              Conversation summary ingested into XTrace.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
