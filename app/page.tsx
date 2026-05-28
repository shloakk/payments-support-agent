'use client';

import { useState, useRef } from 'react';
import ChatPanel from '@/components/ChatPanel';
import MemoryPanel from '@/components/MemoryPanel';
import UserSelector from '@/components/UserSelector';
import MemoryToggle from '@/components/MemoryToggle';
import { DEMO_USERS, type ChatMessage, type DemoUser, type RetrievedFact, type ProposedAction, type ActionResult } from '@/lib/types';
import Link from 'next/link';

export default function Home() {
  const [selectedUser, setSelectedUser] = useState<DemoUser>(DEMO_USERS[0]);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [facts, setFacts] = useState<RetrievedFact[]>([]);
  const [alerts, setAlerts] = useState<RetrievedFact[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [proposedAction, setProposedAction] = useState<ProposedAction | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  function handleUserSelect(user: DemoUser) {
    abortRef.current?.abort();
    setSelectedUser(user);
    setMessages([]);
    setFacts([]);
    setAlerts([]);
    setProposedAction(null);
  }

  async function handleSendMessage(text: string) {
    const userMsg: ChatMessage = { role: 'user', content: text };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setIsStreaming(true);
    setProposedAction(null);

    abortRef.current = new AbortController();

    try {
      const apiMessages = updatedMessages.map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortRef.current.signal,
        body: JSON.stringify({
          messages: apiMessages,
          userId: selectedUser.id,
          memoryEnabled,
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error('Stream failed');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      let assistantContent = '';
      let retrievedFacts: RetrievedFact[] = [];
      let metaBuffer = '';
      let actionBuffer = '';
      let inMeta = false;
      let inAction = false;

      const assistantMsgIndex = updatedMessages.length;
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: '', factsUsed: 0 },
      ]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });

        for (let i = 0; i < chunk.length; i++) {
          const ch = chunk[i];

          // \x02...\x03 = facts + alerts metadata
          if (ch === '\x02') {
            inMeta = true;
            metaBuffer = '';
            continue;
          }
          if (ch === '\x03' && inMeta) {
            inMeta = false;
            try {
              const meta = JSON.parse(metaBuffer) as { facts: RetrievedFact[]; alerts: RetrievedFact[] };
              retrievedFacts = meta.facts ?? [];
              setFacts(retrievedFacts);
              if (meta.alerts?.length > 0) setAlerts(meta.alerts);
            } catch {
              // ignore
            }
            continue;
          }

          // \x04...\x05 = proposedAction
          if (ch === '\x04') {
            inAction = true;
            actionBuffer = '';
            continue;
          }
          if (ch === '\x05' && inAction) {
            inAction = false;
            try {
              const action = JSON.parse(actionBuffer) as ProposedAction;
              setProposedAction(action);
            } catch {
              // ignore
            }
            continue;
          }

          if (inMeta) {
            metaBuffer += ch;
          } else if (inAction) {
            actionBuffer += ch;
          } else {
            assistantContent += ch;
            setMessages((prev) => {
              const next = [...prev];
              next[assistantMsgIndex] = {
                role: 'assistant',
                content: assistantContent,
                factsUsed: retrievedFacts.length,
              };
              return next;
            });
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: 'Sorry, something went wrong. Please try again.',
          },
        ]);
      }
    } finally {
      setIsStreaming(false);
    }
  }

  function handleActionConfirm(result: ActionResult) {
    setProposedAction(null);
    const summary = result.data?.url
      ? `Action completed: ${result.summary}\n\nPayment method update link: ${result.data.url}`
      : `Action completed: ${result.summary}`;
    setMessages((prev) => [
      ...prev,
      { role: 'assistant', content: summary },
    ]);
  }

  function handleActionCancel() {
    setProposedAction(null);
    handleSendMessage('Never mind, I\'d like to decline that action.');
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Header */}
      <header className="border-b border-gray-200 bg-white px-6 py-4 shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600">
              <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <h1 className="text-base font-semibold text-gray-900">Payment Support w/ XTrace</h1>
              <p className="text-xs text-gray-500">Persistent memory · v2</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/admin"
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              Admin Panel
            </Link>
            <div className="flex items-center gap-2">
              <span className={`text-sm font-medium ${memoryEnabled ? 'text-indigo-700' : 'text-gray-400'}`}>
                Memory {memoryEnabled ? 'ON' : 'OFF'}
              </span>
              <MemoryToggle enabled={memoryEnabled} onToggle={setMemoryEnabled} />
            </div>
          </div>
        </div>
      </header>

      {/* User selector */}
      <div className="border-b border-gray-200 bg-white px-6 py-4">
        <div className="mx-auto max-w-7xl">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-gray-400">Select customer</p>
          <UserSelector selectedId={selectedUser.id} onSelect={handleUserSelect} />
        </div>
      </div>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        <div className="mx-auto flex w-full max-w-7xl gap-0 overflow-hidden">
          {/* Chat panel */}
          <div className="flex w-0 flex-1 flex-col overflow-hidden border-r border-gray-200 bg-gray-50">
            <div className="border-b border-gray-200 bg-white px-6 py-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
                  {selectedUser.avatarInitials}
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">{selectedUser.name}</p>
                  <p className="text-xs text-gray-500">{selectedUser.scenario}</p>
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-hidden">
              <ChatPanel
                messages={messages}
                memoryEnabled={memoryEnabled}
                onSendMessage={handleSendMessage}
                isStreaming={isStreaming}
                alerts={alerts}
                proposedAction={proposedAction}
                onActionConfirm={handleActionConfirm}
                onActionCancel={handleActionCancel}
              />
            </div>
          </div>

          {/* Memory panel */}
          <div className="w-[380px] shrink-0 overflow-hidden bg-white">
            <MemoryPanel
              facts={facts}
              memoryEnabled={memoryEnabled}
              userId={selectedUser.id}
              messages={messages}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
