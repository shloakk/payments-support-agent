'use client';

import { useState, useEffect } from 'react';
import AdminCustomerRow from '@/components/AdminCustomerRow';
import StripeEventFeed from '@/components/StripeEventFeed';
import MemoryTimeline from '@/components/MemoryTimeline';
import type { StripeCustomerSummary, RetrievedFact } from '@/lib/types';
import Link from 'next/link';

export default function AdminPage() {
  const [customers, setCustomers] = useState<StripeCustomerSummary[]>([]);
  const [selectedUser, setSelectedUser] = useState<StripeCustomerSummary | null>(null);
  const [userFacts, setUserFacts] = useState<RetrievedFact[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingFacts, setLoadingFacts] = useState(false);
  const [activeTab, setActiveTab] = useState<'timeline' | 'events'>('timeline');

  useEffect(() => {
    fetchCustomers();
  }, []);

  async function fetchCustomers() {
    setLoadingCustomers(true);
    try {
      const res = await fetch('/api/stripe/customers');
      if (res.ok) {
        const data = (await res.json()) as { customers: StripeCustomerSummary[] };
        setCustomers(data.customers ?? []);
        if (data.customers?.length > 0 && !selectedUser) {
          handleSelectUser(data.customers[0]);
        }
      }
    } catch {
      // ignore
    } finally {
      setLoadingCustomers(false);
    }
  }

  async function handleSelectUser(customer: StripeCustomerSummary) {
    setSelectedUser(customer);
    setLoadingFacts(true);
    try {
      const results = await fetch(`/api/stripe/customers/facts?userId=${customer.userId}`);
      if (results.ok) {
        const data = (await results.json()) as { facts: RetrievedFact[] };
        setUserFacts(data.facts ?? []);
      }
    } catch {
      setUserFacts([]);
    } finally {
      setLoadingFacts(false);
    }
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-gray-50">
      {/* Header */}
      <header className="border-b border-gray-200 bg-white px-6 py-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600">
              <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <h1 className="text-base font-semibold text-gray-900">XTrace Admin</h1>
              <p className="text-xs text-gray-500">Customer ops view · read-only</p>
            </div>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            ← Back to Support
          </Link>
        </div>
      </header>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Customer list */}
        <div className="w-72 shrink-0 overflow-y-auto border-r border-gray-200 bg-white p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-400">
            Customers ({customers.length})
          </p>
          {loadingCustomers ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-lg bg-gray-100" />
              ))}
            </div>
          ) : (
            <div className="space-y-1">
              {customers.map((customer) => (
                <AdminCustomerRow
                  key={customer.userId}
                  customer={customer}
                  selected={selectedUser?.userId === customer.userId}
                  onClick={() => handleSelectUser(customer)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right: Detail panel */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Tabs */}
          <div className="flex border-b border-gray-200 bg-white px-6">
            <button
              onClick={() => setActiveTab('timeline')}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'timeline'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {selectedUser ? `${selectedUser.name}'s Memory` : 'Memory Timeline'}
            </button>
            <button
              onClick={() => setActiveTab('events')}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'events'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Live Event Feed
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {activeTab === 'timeline' ? (
              loadingFacts ? (
                <div className="space-y-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-14 animate-pulse rounded-lg bg-gray-100" />
                  ))}
                </div>
              ) : (
                <MemoryTimeline facts={userFacts} />
              )
            ) : (
              <StripeEventFeed />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
