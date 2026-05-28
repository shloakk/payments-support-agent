import Stripe from 'stripe';
import { config } from './config';

let _client: Stripe | null = null;

export function getStripeClient(): Stripe {
  if (!_client) {
    _client = new Stripe(config.stripeSecretKey, {
      apiVersion: '2026-05-27.dahlia',
    });
  }
  return _client;
}

export const stripe: Stripe = new Proxy({} as Stripe, {
  get(_target, prop) {
    return (getStripeClient() as unknown as Record<string | symbol, unknown>)[prop];
  },
});
