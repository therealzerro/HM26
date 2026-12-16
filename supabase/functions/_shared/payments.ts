/**
 * OPS-13 — payments, built ready and OFF (Ledger 2026-12-15 8:57 PM, Q5: "PAYMENTS last, built ready and OFF with the
 * test provider"). One provider interface, one implementation: a test provider. No real provider, key, wallet or account.
 * Pure apart from WebCrypto, so it is unit-tested.
 */
export const PAYMENTS_LIVE: boolean = false;   // the operator's switch. false = order-confirm answers every caller "not found"

export type OrderState = 'created' | 'pending' | 'paid' | 'expired' | 'underpaid' | 'late' | 'failed' | 'refunded' | 'cancelled';
export type ConfirmKind = 'pending' | 'paid' | 'expired' | 'failed' | 'refunded';
export interface Confirmation { delivery: string; ref: string; kind: ConfirmKind; cents: number; currency: string }
export interface PaymentProvider {
  readonly name: string;
  /** A reference for a new order. A real provider would open its own invoice here. */
  createOrder(orderId: string): Promise<{ ref: string }>;
  /** True only when the signature is this provider's over the exact bytes received. */
  verifyConfirmation(raw: Uint8Array, signature: string | null): Promise<boolean>;
  /** null = not a confirmation this code understands. */
  parseConfirmation(raw: Uint8Array): Confirmation | null;
}

const KINDS: readonly ConfirmKind[] = ['pending', 'paid', 'expired', 'failed', 'refunded'];
const bytes = (hex: string) => new Uint8Array((hex.match(/../g) ?? []).map(h => parseInt(h, 16)));
const hmacKey = (secret: string) => crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export function testProvider(secret: string): PaymentProvider & { sign(raw: Uint8Array): Promise<string> } {
  return {
    name: 'test',
    createOrder: async orderId => ({ ref: 'test_' + orderId }),
    sign: async raw => Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), raw as BufferSource)), b => b.toString(16).padStart(2, '0')).join(''),
    // subtle.verify compares in constant time. An empty secret can never verify.
    verifyConfirmation: async (raw, signature) => !!secret && !!signature && /^[0-9a-f]{64}$/.test(signature)
      && crypto.subtle.verify('HMAC', await hmacKey(secret), bytes(signature) as BufferSource, raw as BufferSource),
    parseConfirmation: raw => {
      try {
        const c = JSON.parse(new TextDecoder().decode(raw)) as Confirmation;
        const ok = typeof c.delivery === 'string' && /^[\w-]{1,80}$/.test(c.delivery) && typeof c.ref === 'string' && /^[\w-]{1,80}$/.test(c.ref)
          && KINDS.includes(c.kind) && Number.isInteger(c.cents) && c.cents >= 0 && typeof c.currency === 'string';
        return ok ? { delivery: c.delivery, ref: c.ref, kind: c.kind, cents: c.cents, currency: c.currency } : null;
      } catch { return null; }
    },
  };
}

/** The rule for one confirmation. The database function order_confirm() holds the same rule, under a row lock. */
export function nextState(order: { state: OrderState; cents: number; currency: string }, c: { kind: ConfirmKind; cents: number; currency: string }): OrderState {
  const open = order.state === 'created' || order.state === 'pending';
  switch (c.kind) {
    case 'pending': return order.state === 'created' ? 'pending' : order.state;
    case 'expired': return open ? 'expired' : order.state;
    case 'failed': return open ? 'failed' : order.state;
    case 'refunded': return ['paid', 'underpaid', 'late'].includes(order.state) ? 'refunded' : order.state;
    case 'paid':
      if (!open && order.state !== 'underpaid') return ['expired', 'cancelled', 'failed'].includes(order.state) ? 'late' : order.state;
      return c.currency !== order.currency || c.cents < order.cents ? 'underpaid' : 'paid';
  }
}
export type Adjust = 'mark_paid' | 'cancel' | 'refund_mark';
/** What the operator may do by hand, and from which states. */
export const ADJUST: Record<Adjust, { from: readonly OrderState[]; to: OrderState }> = {
  mark_paid: { from: ['created', 'pending', 'underpaid', 'late', 'expired', 'failed'], to: 'paid' },
  cancel: { from: ['created', 'pending', 'underpaid', 'late'], to: 'cancelled' },
  refund_mark: { from: ['paid', 'underpaid', 'late'], to: 'refunded' },
};
