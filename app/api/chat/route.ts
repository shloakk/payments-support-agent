import { NextRequest } from 'next/server';
import { anthropicClient } from '@/lib/anthropic';
import { memoryClient } from '@/lib/xtrace';
import { buildSystemPrompt, buildEmptySystemPrompt, AGENT_TOOLS } from '@/lib/prompts';
import { inferFactType, type RetrievedFact, type ProposedAction, type AgentAction } from '@/lib/types';
import type Anthropic from '@anthropic-ai/sdk';

export const runtime = 'nodejs';

type IncomingMessage = { role: 'user' | 'assistant'; content: string };

export async function POST(req: NextRequest) {
  try {
    const { messages, userId, memoryEnabled } = (await req.json()) as {
      messages: IncomingMessage[];
      userId: string;
      memoryEnabled: boolean;
    };

    if (!userId) {
      return new Response(JSON.stringify({ error: 'userId is required' }), { status: 400 });
    }

    const lastUserMessage = messages.filter((m) => m.role === 'user').at(-1)?.content ?? '';
    const isFirstMessage = messages.filter((m) => m.role === 'user').length <= 1;

    let facts: RetrievedFact[] = [];
    let alerts: RetrievedFact[] = [];

    if (memoryEnabled) {
      try {
        const results = await memoryClient.memories.search({
          query: lastUserMessage,
          filters: { user_id: userId },
          limit: 8,
        });
        facts = (results.data ?? []).map((m) => ({
          id: m.id,
          text: m.text ?? '',
          score: m.score ?? 0,
          type: inferFactType(m.text ?? ''),
        }));

        // On first message, search for unresolved high-priority events
        if (isFirstMessage) {
          const alertResults = await memoryClient.memories.search({
            query: 'failed declined dispute pending',
            filters: { user_id: userId },
            limit: 5,
          });
          const alertFacts = (alertResults.data ?? []).map((m) => ({
            id: m.id,
            text: m.text ?? '',
            score: m.score ?? 0,
            type: inferFactType(m.text ?? ''),
          }));
          // Only surface genuinely concerning facts as alerts
          alerts = alertFacts.filter(
            (f) =>
              (f.type === 'dispute' || f.type === 'charge') &&
              f.score > 0.4 &&
              !facts.some((existing) => existing.id === f.id),
          );
        }
      } catch (err) {
        console.error('XTrace search failed:', err);
      }
    }

    const systemPrompt = memoryEnabled
      ? buildSystemPrompt(facts, alerts)
      : buildEmptySystemPrompt();

    const anthropicMessages: Anthropic.MessageParam[] = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const stream = await anthropicClient.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: systemPrompt,
      messages: anthropicMessages,
      tools: memoryEnabled ? AGENT_TOOLS : [],
      stream: true,
    });

    const encoder = new TextEncoder();
    let proposedAction: ProposedAction | null = null;

    const readable = new ReadableStream({
      async start(controller) {
        // Send facts + alerts as first metadata chunk
        const meta = { facts, alerts };
        const metaChunk = `\x02${JSON.stringify(meta)}\x03`;
        controller.enqueue(encoder.encode(metaChunk));

        let toolName: string | null = null;
        let inputJson = '';

        try {
          for await (const event of stream) {
            if (event.type === 'content_block_start') {
              if (event.content_block.type === 'tool_use') {
                toolName = event.content_block.name;
                inputJson = '';
              }
            } else if (event.type === 'content_block_delta') {
              if (event.delta.type === 'text_delta') {
                controller.enqueue(encoder.encode(event.delta.text));
              } else if (event.delta.type === 'input_json_delta') {
                inputJson += event.delta.partial_json;
              }
            } else if (event.type === 'content_block_stop') {
              if (toolName && inputJson) {
                try {
                  const input = JSON.parse(inputJson) as Record<string, unknown>;
                  const action = mapToolToAction(toolName, input, userId);
                  if (action) {
                    proposedAction = { action, userId };
                  }
                } catch {
                  console.error('Failed to parse tool input:', inputJson);
                }
                toolName = null;
                inputJson = '';
              }
            }
          }
        } finally {
          if (proposedAction) {
            const actionChunk = `\x04${JSON.stringify(proposedAction)}\x05`;
            controller.enqueue(encoder.encode(actionChunk));
          }
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Facts-Count': String(facts.length),
        'Transfer-Encoding': 'chunked',
      },
    });
  } catch (err) {
    console.error('Chat route error:', err);
    return new Response(
      JSON.stringify({ error: 'An error occurred. Please try again.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }
}

function mapToolToAction(
  toolName: string,
  input: Record<string, unknown>,
  userId: string,
): AgentAction | null {
  switch (toolName) {
    case 'propose_refund':
      return {
        type: 'refund',
        chargeId: String(input.charge_id ?? ''),
        amount: Number(input.amount_cents ?? 0),
        reason: String(input.reason ?? 'requested_by_customer'),
        explanation: String(input.explanation ?? ''),
      };
    case 'propose_payment_link':
      return {
        type: 'payment_link',
        customerId: String(input.customer_id ?? userId),
        explanation: String(input.explanation ?? ''),
      };
    case 'propose_retry':
      return {
        type: 'retry_charge',
        subscriptionId: String(input.subscription_id ?? ''),
        explanation: String(input.explanation ?? ''),
      };
    case 'propose_cancel':
      return {
        type: 'cancel_subscription',
        subscriptionId: String(input.subscription_id ?? ''),
        reason: String(input.reason ?? ''),
        explanation: String(input.explanation ?? ''),
      };
    default:
      return null;
  }
}
