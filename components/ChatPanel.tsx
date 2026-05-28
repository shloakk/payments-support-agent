'use client';

import { useRef, useEffect, useState } from 'react';
import type { ChatMessage, RetrievedFact, ProposedAction, ActionResult } from '@/lib/types';
import ActionCard from './ActionCard';
import ProactiveAlert from './ProactiveAlert';

export default function ChatPanel({
  messages,
  memoryEnabled,
  onSendMessage,
  isStreaming,
  alerts,
  proposedAction,
  onActionConfirm,
  onActionCancel,
}: {
  messages: ChatMessage[];
  memoryEnabled: boolean;
  onSendMessage: (text: string) => void;
  isStreaming: boolean;
  alerts: RetrievedFact[];
  proposedAction: ProposedAction | null;
  onActionConfirm: (result: ActionResult) => void;
  onActionCancel: () => void;
}) {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, proposedAction]);

  function handleSend() {
    const text = input.trim();
    if (!text || isStreaming) return;
    setInput('');
    onSendMessage(text);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="flex h-full flex-col">
      {!memoryEnabled && (
        <div className="border-b border-amber-200 bg-amber-50 px-6 py-2.5">
          <p className="text-xs font-medium text-amber-700">
            Memory disabled — agent has no customer context
          </p>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-50">
                <svg className="h-7 w-7 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                </svg>
              </div>
              <p className="text-sm font-medium text-gray-600">Start a conversation</p>
              <p className="mt-1 text-xs text-gray-400">
                {memoryEnabled
                  ? 'The agent has full context about this customer.'
                  : 'Memory is OFF — the agent will ask for your details.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Show proactive alert above the first message if alerts exist */}
            {alerts.length > 0 && <ProactiveAlert alerts={alerts} />}

            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="mr-2 mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                    AI
                  </div>
                )}
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-slate-700 text-white rounded-tr-sm'
                      : 'bg-white shadow-sm border border-gray-100 text-gray-800 rounded-tl-sm'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  {msg.role === 'assistant' && msg.factsUsed !== undefined && memoryEnabled && (
                    <span className="mt-2 inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-600">
                      {msg.factsUsed} fact{msg.factsUsed !== 1 ? 's' : ''} used
                    </span>
                  )}
                </div>
              </div>
            ))}

            {/* Render ActionCard inline after last AI message */}
            {proposedAction && !isStreaming && (
              <div className="flex justify-start pl-9">
                <div className="w-full max-w-[85%]">
                  <ActionCard
                    proposed={proposedAction}
                    onConfirm={onActionConfirm}
                    onCancel={onActionCancel}
                  />
                </div>
              </div>
            )}
          </>
        )}

        {isStreaming && (
          <div className="flex justify-start">
            <div className="mr-2 mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
              AI
            </div>
            <div className="rounded-2xl rounded-tl-sm bg-white px-4 py-3 shadow-sm border border-gray-100">
              <div className="flex space-x-1">
                <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:0ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:150ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="border-t border-gray-200 px-4 py-4">
        <div className="flex gap-2 items-end">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            rows={1}
            disabled={isStreaming}
            className="flex-1 resize-none rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-50 transition-all"
            style={{ minHeight: '44px', maxHeight: '120px' }}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isStreaming}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition-all hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
