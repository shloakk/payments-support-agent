'use client';

import { useState, useEffect, useRef } from 'react';

type StripeEvent = {
  id: string;
  type: string;
  created: number;
  customerId: string;
  customerName: string;
  amount?: number;
};

const EVENT_COLORS: Record<string, string> = {
  payment_intent: 'bg-yellow-100 text-yellow-700',
  charge: 'bg-orange-100 text-orange-700',
  customer: 'bg-blue-100 text-blue-700',
  invoice: 'bg-purple-100 text-purple-700',
};

function eventColor(type: string): string {
  const prefix = type.split('.')[0];
  return EVENT_COLORS[prefix] ?? 'bg-gray-100 text-gray-600';
}

function formatEventType(type: string): string {
  return type.replace(/_/g, ' ').replace(/\./g, ' · ');
}

function formatTime(unixTs: number): string {
  const diff = Date.now() - unixTs * 1000;
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

export default function StripeEventFeed() {
  const [events, setEvents] = useState<StripeEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function fetchEvents() {
    try {
      const res = await fetch('/api/stripe/customers');
      if (res.ok) {
        const data = (await res.json()) as { recentEvents: StripeEvent[] };
        setEvents(data.recentEvents ?? []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchEvents();
    intervalRef.current = setInterval(fetchEvents, 10000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 text-sm text-gray-400">
        Loading events…
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-sm text-gray-400">
        No recent events. Trigger one with the Stripe CLI.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {events.map((event) => (
        <div
          key={event.id}
          className="flex items-start gap-3 rounded-lg border border-gray-100 bg-white p-3"
        >
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${eventColor(event.type)}`}>
            {event.type.split('.')[0]}
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-gray-800 truncate">{formatEventType(event.type)}</p>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-400">
              <span>{event.customerName}</span>
              {event.amount !== undefined && (
                <>
                  <span>·</span>
                  <span>${(event.amount / 100).toFixed(2)}</span>
                </>
              )}
              <span>·</span>
              <span>{formatTime(event.created)}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
