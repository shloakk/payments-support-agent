export type DemoUser = {
  id: string;
  name: string;
  avatarInitials: string;
  scenario: string;
};

export type RetrievedFact = {
  id: string;
  text: string;
  score: number;
  type: 'subscription' | 'charge' | 'dispute' | 'refund' | 'support' | 'action' | 'other';
  createdAt?: string;
  source?: 'stripe_event' | 'support_contact' | 'seeded' | 'agent_action';
};

export type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
  factsUsed?: number;
};

export type AgentAction =
  | { type: 'refund'; chargeId: string; amount: number; reason: string; explanation: string }
  | { type: 'payment_link'; customerId: string; explanation: string }
  | { type: 'retry_charge'; subscriptionId: string; explanation: string }
  | { type: 'cancel_subscription'; subscriptionId: string; reason: string; explanation: string };

export type ProposedAction = {
  action: AgentAction;
  userId: string;
};

export type EligibilityResult =
  | { eligible: true }
  | { eligible: false; reason: string };

export type ActionResult = {
  success: boolean;
  summary: string;
  data?: Record<string, unknown>;
};

export type StripeCustomerSummary = {
  userId: string;
  name: string;
  email: string;
  stripeCustomerId: string;
  subscriptionStatus: string;
  factCount: number;
  lastEventType?: string;
  lastEventDate?: string;
  lastSupportDate?: string;
};

export function inferFactType(text: string): RetrievedFact['type'] {
  const t = text.toLowerCase();
  if (t.includes('dispute') || t.includes('chargeback')) return 'dispute';
  if (t.includes('refund')) return 'refund';
  if (t.includes('agent action') || t.includes('action executed') || t.includes('action completed')) return 'action';
  if (t.includes('plan') || t.includes('subscription') || t.includes('trial')) return 'subscription';
  if (
    t.includes('charge') ||
    t.includes('payment') ||
    t.includes('card') ||
    t.includes('declined') ||
    t.includes('insufficient') ||
    t.includes('do_not_honor')
  )
    return 'charge';
  if (t.includes('support') || t.includes('contact') || t.includes('resolved')) return 'support';
  return 'other';
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: 'user_alice',
    name: 'Alice Chen',
    avatarInitials: 'AC',
    scenario: 'Premium plan · card declined · open dispute',
  },
  {
    id: 'user_bob',
    name: 'Bob Martinez',
    avatarInitials: 'BM',
    scenario: 'Basic plan past_due · updated payment method',
  },
  {
    id: 'user_carol',
    name: 'Carol Kim',
    avatarInitials: 'CK',
    scenario: 'Free trial expiring · first charge failed',
  },
];
