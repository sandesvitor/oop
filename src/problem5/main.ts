/*
Problem 5 — Payment Gateway Adapters (Adapter Pattern + D + O)

Domain: An e-commerce app needs to accept payments via three providers, each with a completely
different API shape:

    Stripe SDK expects:
        { amount: number (cents),    currency: 'usd' | 'eur' | ..., source: string (token) }
        returns: { id: string, status: 'succeeded' | 'failed', livemode: boolean }

    PayPal SDK expects:
        { total: string (dollars, e.g. '99.99'),  currency_code: 'USD',  payer_id: string }
        returns: { transactionId: string, state: 'approved' | 'denied' }

    Pix SDK (Brazilian instant payment) expects:
        { valor: number (BRL reais),  chave: string (PIX key),  descricao: string }
        returns: { idTransacao: string, sucesso: boolean }

Your business code (OrderService) should call ONE method:
    paymentService.charge(order, paymentMethod) → ChargeResult

where ChargeResult is your domain's unified shape, e.g.:
    { transactionId: string, success: boolean, provider: string }

Rules:
    - OrderService must NOT know which providers exist.
    - Each provider's quirks (cents vs reais vs string-dollars, Portuguese fields, different status
      enums) are absorbed inside an adapter.
    - All adapters implement a common PaymentGateway interface.
    - Mock the third-party SDKs — write a MockStripeSDK, MockPayPalSDK, MockPixSDK that just log
      and return canned responses. The exercise is the adapter layer, not the network call.
    - Adding a new provider (e.g., ApplePay, Mercado Pago) must not modify OrderService or any
      existing adapter — only a new adapter class.

SOLID constraints:
    - Adapter Pattern — Each adapter wraps one foreign SDK and translates between its shape and
      your domain's contract.
    - D — OrderService depends on PaymentGateway, never on Stripe/PayPal/Pix directly.
        DIP layered: Each adapter depends on the SDK abstraction (e.g., StripeSDK interface),
        not on a concrete network client. Lets you mock for tests.
    - O — New providers = new adapter class only. Zero edits to existing adapters or to
      OrderService.
    - L — Every adapter must satisfy the same charge() contract: same input shape, same return
      shape, same error semantics. The fact that one provider returns 'succeeded' and another
      returns 'approved' must be hidden inside the adapter.
    - I — A PaymentGateway that exposes only charge() (and maybe refund()) is narrower than one
      that bolts on provider-specific methods like processWebhook() or generatePixQR().
      Per-provider extras live on per-provider adapters or sub-interfaces — not the unified one.

Trap to avoid: passing the raw SDK object into OrderService, then writing
    if (provider === 'stripe') stripeSdk.charge({ amount: ... })
    else if (provider === 'paypal') paypalSdk.execute({ total: ... })
    else if (provider === 'pix') pixSdk.cobrar({ valor: ... })
inside the service. That's the type-tag anti-pattern from Problem 2 plus tight coupling to every
SDK simultaneously. The whole point of an adapter is to translate ONCE, at the boundary.

Hint: a typical shape looks like
    interface PaymentGateway {
        charge(amount: number, currency: string, paymentMethod: PaymentMethod): ChargeResult;
    }

    class StripeAdapter implements PaymentGateway {
        constructor(private sdk: StripeSDK) {}
        charge(amount, currency, pm) {
            const response = this.sdk.charge({
                amount: Math.round(Math.round(amount * 100)),    // dollars → cents
                currency: currency.toLowerCase(),    // 'USD' → 'usd'
                source: pm.token,
            });
            return {
                transactionId: response.id,
                success: response.status === 'succeeded',
                provider: 'stripe',
            };
        }
    }

The adapter's job: input translation, call the SDK, output translation. Three steps.

Try this after the basic flow works:
    - Add a fourth provider: ApplePay (invent a quirky API for it). No edits anywhere except a
      new adapter class.
    - Implement refund() on the gateway interface. Notice that not every provider supports
      refunds the same way — does that hint at ISP?
    - Have OrderService accept a list of PaymentGateways and try each in order until one
      succeeds (failover). Notice how the substitutability requirement (L) becomes critical.

---

- S — Single Responsibility Principle: a class should have one reason to change (one responsibility, one actor it answers to).
- O — Open/Closed Principle: open for extension, closed for modification (add new behavior via new code, not by editing existing code).
- L — Liskov Substitution Principle: subtypes must be usable anywhere their parent type is, without breaking expectations.
- I — Interface Segregation Principle: clients shouldn't be forced to depend on methods they don't use (prefer many small interfaces over one fat one).
- D — Dependency Inversion Principle: depend on abstractions, not on concrete implementations (high-level modules don't import low-level details).

*/

import { randomUUID } from "node:crypto";

enum PaymentProvider {
    stripe = 'STRIPE',
    paypal = 'PAYPAL',
    pix = 'PIX',
    applePay = 'APPLE_PAY',
}

type PaymentMethod =
    | { provider: PaymentProvider.stripe, token: string }
    | { provider: PaymentProvider.paypal, payerId: string }
    | { provider: PaymentProvider.pix, pixKey: string, description: string }
    | { provider: PaymentProvider.applePay, currencyISO: string, deviceAccountNumber: string, merchantId: string }

type ChargeResult = {
    transactionId: string;
    success: boolean;
    provider: string;
}

type RefundResult = {
    refundId: string;
    success: boolean;
    provider: PaymentProvider;
    amountRefunded?: number;
};

interface PaymentGateway {
    readonly provider: string;
    charge(amount: number, currency: string, paymentMethod: PaymentMethod): ChargeResult;
}

interface Refundable {
    refund(transactionId: string, amount?: number): RefundResult
}

// INFRASTRUCTURE LAYER
interface StripeSDK {
    charge(
        amount: number,
        currency: string,
        source: string
    ): {
        id: string;
        status: 'succeeded' | 'failed';
        livemod: boolean
    };

    refund(
        charge: string,
        amount?: number,
        reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer'
    ): {
        id: string,
        status: 'succeeded' | 'pending' | 'failed',
        amountRefunded: number
    };
}

interface PayPalSDK {
    charge(
        total: string,
        currency_code: string,
        payer_id: string
    ): {
        transactionId: string;
        state: 'approved' | 'denied'
    };

    refund(
        capture_id: string,
        amount?: { value: string; currency_code: string },
        note_to_payer?: string
    ): {
        id: string,
        status: 'COMPLETED' | 'PENDING' | 'FAILED',
        amount: { value: string; currency_code: string }
    };
}

interface PixSDK {
    charge(valor: number, chave: string, descricao: string): { idTransacao: string; sucesso: boolean };
}

interface ApplePaySDK {
    pay(payload: { amountMinor: number; currencyISO: string; deviceAccountNumber: string; merchantId: string }): { paymentToken: string; ok: 0 | 1 };
}

class MockStripeSDK implements StripeSDK {
    charge(amount: number, currency: string, source: string): { id: string; status: 'succeeded' | 'failed'; livemod: boolean } {
        console.log(`[Mock Stripe] received: amount=${amount} currency=${currency} source=${source}`);
        return {
            id: randomUUID(),
            livemod: false,
            status: 'succeeded'
        }
    }

    refund(
        charge: string,
        amount?: number,
        reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer'
    ): {
        id: string,
        status: 'succeeded' | 'pending' | 'failed',
        amountRefunded: number
    } {
        console.log(`[Mock Stripe] REFUND: charge=${charge} amount=${amount} reason=${reason}`);
        return {
            amountRefunded: amount || 0,
            id: randomUUID(),
            status: 'succeeded',
        }

    }
}

class MockPayPalSDK implements PayPalSDK {
    charge(total: string, currency_code: string, payer_id: string): { transactionId: string; state: 'approved' | 'denied' } {
        console.log(`[Mock PayPal] received: total='${total}' currency_code=${currency_code} payer_id=${payer_id}`);
        return {
            transactionId: randomUUID(),
            state: 'approved',
        }
    }

    refund(
        capture_id: string,
        amount?: { value: string; currency_code: string },
        note_to_payer?: string
    ): {
        id: string,
        status: 'COMPLETED' | 'PENDING' | 'FAILED',
        amount: { value: string; currency_code: string }
    } {
        console.log(`[Mock PayPal] REFUND: capture_id=${capture_id} amount=${amount?.value} note_to_payer=${note_to_payer}`);
        return {
            amount: amount ?? { value: '0.00', currency_code: 'USD' },
            id: randomUUID(),
            status: 'COMPLETED',
        }
    }
}

class MockPixSDK implements PixSDK {
    charge(valor: number, chave: string, descricao: string): { idTransacao: string; sucesso: boolean } {
        console.log(`[Mock Pix] recebeu: valor=${valor} chave=${chave} descricao='${descricao}'`);
        return {
            idTransacao: randomUUID(),
            sucesso: true,
        }

    }
}

class MockApplePaySDK implements ApplePaySDK {
    pay(payload: { amountMinor: number; currencyISO: string; deviceAccountNumber: string; merchantId: string; }): { paymentToken: string; ok: 0 | 1; } {
        console.log(`[Mock Apple Pay] recebeu: amountMinor=${payload.amountMinor} currencyISO=${payload.currencyISO} deviceAccountNumber='${payload.deviceAccountNumber} merchantId=${payload.merchantId}'`);
        return {
            paymentToken: randomUUID(),
            ok: 0,
        }
    }
}

// ADAPTERS
class StripeAdapter implements PaymentGateway, Refundable {
    readonly provider: PaymentProvider = PaymentProvider.stripe;
    constructor(
        private stripeSdk: StripeSDK,
    ) { }

    charge(amount: number, currency: string, paymentMethod: PaymentMethod): ChargeResult {
        if (paymentMethod.provider !== PaymentProvider.stripe) {
            throw new Error('PayPalAdapter received a non-PayPal PaymentMethod');
        }
        const result = this.stripeSdk.charge(Math.round(amount * 100), currency.toLowerCase(), paymentMethod.token);
        return {
            provider: paymentMethod.provider,
            success: result.status === 'succeeded' ? true : false,
            transactionId: result.id,
        }
    }

    refund(transactionId: string, amount?: number): RefundResult {
        const result = this.stripeSdk.refund(
            transactionId,
            amount === undefined ? undefined : Math.round(amount * 100),
        );
        return {
            refundId: result.id,
            success: result.status === 'succeeded',
            provider: PaymentProvider.stripe,
            amountRefunded: result.amountRefunded / 100,
        }
    }
}

class PayPalAdapter implements PaymentGateway, Refundable {
    readonly provider: PaymentProvider = PaymentProvider.paypal;
    constructor(
        private paypalSdk: PayPalSDK,
    ) { }

    charge(amount: number, currency: string, paymentMethod: PaymentMethod): ChargeResult {
        if (paymentMethod.provider !== PaymentProvider.paypal) {
            throw new Error('PayPalAdapter received a non-PayPal PaymentMethod');
        }
        const result = this.paypalSdk.charge(amount.toFixed(2), currency.toUpperCase(), paymentMethod.payerId);
        return {
            provider: paymentMethod.provider,
            success: result.state === 'approved' ? true : false,
            transactionId: result.transactionId,
        }
    }

    refund(transactionId: string, amount?: number): RefundResult {
        const result = this.paypalSdk.refund(
            transactionId,
            amount === undefined ? undefined : { value: amount.toFixed(2), currency_code: 'USD' },
        );
        return {
            refundId: result.id,
            success: result.status === 'COMPLETED',
            provider: PaymentProvider.paypal,
            amountRefunded: parseFloat(result.amount.value),
        }
    }
}

class PixAdapter implements PaymentGateway {
    readonly provider: PaymentProvider = PaymentProvider.pix;
    constructor(
        private pixSdk: PixSDK,
    ) { }

    charge(amount: number, currency: string, paymentMethod: PaymentMethod): ChargeResult {
        if (paymentMethod.provider !== PaymentProvider.pix) {
            throw new Error('StripeAdapter received a non-Stripe PaymentMethod');
        }
        const result = this.pixSdk.charge(amount, paymentMethod.pixKey, paymentMethod.description);
        return {
            provider: paymentMethod.provider,
            success: result.sucesso,
            transactionId: result.idTransacao,
        }
    }
}

class ApplePayAdapter implements PaymentGateway {
    readonly provider: PaymentProvider = PaymentProvider.applePay;
    constructor(
        private applePay: ApplePaySDK,
    ) { }

    charge(amount: number, currency: string, paymentMethod: PaymentMethod): ChargeResult {
        if (paymentMethod.provider !== PaymentProvider.applePay) {
            throw new Error('ApplePayAdapter received a non-ApplePay PaymentMethod');
        }
        const result = this.applePay.pay(
            {
                amountMinor: Math.round(amount * 100),
                currencyISO: paymentMethod.currencyISO,
                deviceAccountNumber: paymentMethod.deviceAccountNumber,
                merchantId: paymentMethod.merchantId
            }
        );

        return {
            provider: paymentMethod.provider,
            success: result.ok === 0 ? true : false,
            transactionId: result.paymentToken,
        }
    }
}

// Domain
class Order {
    constructor(
        public id: string,
        public amount: number,
        public currency: string,
        public paymentMethod: PaymentMethod,
    ) { }
}

function isRefundable(g: unknown): g is Refundable {
    return typeof g === 'object' && g !== null && 'refund' in g;
}

class OrderService {
    constructor(
        private paymentGateways: PaymentGateway[],
    ) { }

    executePayment(order: Order): ChargeResult | null {
        const gateway = this.paymentGateways.find(p => p.provider === order.paymentMethod.provider);
        if (!gateway) {
            console.log(`Gateway [${order.paymentMethod.provider}] not defined`)
            return null;
        }
        return gateway.charge(order.amount, order.currency, order.paymentMethod);
    }

    executeRefund(order: Order, transactionId: string, amount?: number): RefundResult {
        const gateway = this.paymentGateways.find(p => p.provider === order.paymentMethod.provider);
        if (!gateway) throw new Error('no gateway');
        if (!isRefundable(gateway)) {
            throw new Error(`${gateway.provider} does not support refunds`);
        }
        return gateway.refund(transactionId, amount);
    }
}

function main() {
    const orders = [
        new Order('order-1', 10, 'USD', { provider: PaymentProvider.stripe, token: 'XPTO-STRIPE-1' }),
        new Order('order-2', 6, 'EUR', { provider: PaymentProvider.paypal, payerId: '123345' }),
        new Order('order-3', 88, 'BRL', { provider: PaymentProvider.pix, pixKey: 'sandesvitor@gmail.com', description: 'valeu =)' }),
        new Order('order-4', 88, 'BRL', { provider: PaymentProvider.applePay, currencyISO: 'brl', deviceAccountNumber: '213330000', merchantId: '1234' }),
    ]

    const orderService = new OrderService([
        new StripeAdapter(new MockStripeSDK()),
        new PayPalAdapter(new MockPayPalSDK()),
        new PixAdapter(new MockPixSDK()),
        new ApplePayAdapter(new MockApplePaySDK()),
    ])

    // Track each order's transactionId so we can refund it later
    const charges = new Map<Order, ChargeResult>();
    for (const order of orders) {
        const result = orderService.executePayment(order);
        if (result) charges.set(order, result);
    }

    console.log('\n--- Refunds ---');
    // Refund the first two orders (Stripe + PayPal — both refundable)
    const order1 = orders[0]!;
    const order2 = orders[1]!;
    const order3 = orders[2]!;
    console.log(`Refunding ${order1.id}:`, orderService.executeRefund(order1, charges.get(order1)!.transactionId));
    console.log(`Refunding ${order2.id} (partial $3.00):`, orderService.executeRefund(order2, charges.get(order2)!.transactionId, 3));

    // Try to refund Pix — should throw cleanly
    try {
        orderService.executeRefund(order3, charges.get(order3)!.transactionId);
    } catch (e) {
        console.log(`Refunding ${order3.id}: rejected as expected — "${(e as Error).message}"`);
    }
}

main()