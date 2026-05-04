/*
Problem 4 — Order Lifecycle State Machine (State Pattern + L + O)

Domain: An Order moves through a lifecycle:
    CREATED → PAID → SHIPPED → DELIVERED → COMPLETED
With branches:
    CREATED can also → CANCELLED
    PAID can also → REFUNDED
    SHIPPED can also → RETURN_REQUESTED → REFUNDED

Different states allow different transitions and carry different data:
    - SHIPPED needs a tracking number
    - REFUNDED needs a refund reason
    - CANCELLED needs a cancellation reason
    - DELIVERED can be COMPLETED only after a 7-day return window

Rules:
    - Each state controls which transitions are valid. Calling pay() on a SHIPPED order must fail
      cleanly (throw or return an error result — pick a policy and stay consistent).
    - Each state knows its own transitions; the Order class never branches on its own status.
    - Transitions can carry payload (e.g., trackingNumber when shipping; refundReason when refunding).
    - Adding a new state (e.g., ON_HOLD) must NOT require modifying existing states or the Order.

SOLID constraints:
    - State Pattern — Each state is its own class. The Order delegates transitions to its current state.
    - L — Every state implements the same transition contract. Substituting one for another in the
      orchestrator must not surprise callers. A state that throws on a method another state allows is
      OK as long as the surface is consistent (everyone has the method; some refuse).
    - O — Adding ON_HOLD or AWAITING_RESTOCK = new class only. No edits to existing states.
    - S — Order holds the data; State holds the rules. Don't put validation logic in Order.
    - D — Order depends on the State abstraction, never on PaidState/ShippedState directly.

Trap to avoid: a single Order.transition(newStatus) method with a giant switch statement
deciding what's legal from where. The State pattern replaces that switch with polymorphism —
each state class encapsulates its own rules, and Order just calls the methods.

Hint: a typical contract looks like
    interface OrderState {
        readonly name: OrderStatus;
        pay(order: Order): void;
        ship(order: Order, trackingNumber: string): void;
        cancel(order: Order, reason: string): void;
        deliver(order: Order): void;
        // ...etc
    }
Each state implements every method; states that don't allow a transition throw a clear error.
A `BaseState` abstract class with default-throw implementations keeps individual states tidy.

Try this after the basic flow works:
    - Add ON_HOLD as a new state reachable from PAID. Verify no other state class needs editing.
    - Add a method on Order to query "which transitions are legal right now?" — without the Order
      itself doing the introspection. (Hint: ask the state.)
    - Make the 7-day return window real: DELIVERED.complete() should fail if less than 7 days
      have passed since delivery.

---

- S — Single Responsibility Principle: a class should have one reason to change (one responsibility, one actor it answers to).
- O — Open/Closed Principle: open for extension, closed for modification (add new behavior via new code, not by editing existing code).
- L — Liskov Substitution Principle: subtypes must be usable anywhere their parent type is, without breaking expectations.
- I — Interface Segregation Principle: clients shouldn't be forced to depend on methods they don't use (prefer many small interfaces over one fat one).
- D — Dependency Inversion Principle: depend on abstractions, not on concrete implementations (high-level modules don't import low-level details).

*/

enum OrderStatus {
    created = 'CREATED',
    paid = 'PAID',
    cancelled = 'CANCELLED',
    refunded = 'REFUNDED',
    shipped = 'SHIPPED',
    returnRequest = 'RETURN_REQUEST',
    completed = 'COMPLETED',
    delivered = 'DELIVERED',
    onHold = 'ON_HOLD',
}

// Domain
class Order {
    private state: OrderState;

    get currentState(): OrderStatus {
        return this.state.name;
    }

    constructor(
        public id: string,
    ) {
        this.state = new CreatedOrderState(this);
    }

    changeState(nextState: OrderState) {
        this.state = nextState;
    }

    pay(): void {
        this.state.pay()
    }

    hold(): void {
        this.state.hold()
    }

    ship(trackingNumber: string): void {
        this.state.ship(trackingNumber)
    }

    refund(reason: string): void {
        this.state.refund(reason);
    }

    cancel(reason: string): void {
        this.state.cancel(reason);
    }

    returnRequest(reason: string): void {
        this.state.returnRequest(reason);
    }

    deliver(): void {
        this.state.deliver();
    }

    complete(): void {
        this.state.complete();
    }


}

interface OrderState {
    readonly name: OrderStatus;

    pay(): void;
    hold(): void;
    ship(trackingNumber: string): void;
    cancel(reason: string): void;
    refund(reason: string): void;
    returnRequest(reason: string): void;
    deliver(): void;
    complete(): void;

    legalTransitions(): string[];
}

abstract class BaseOrderState implements OrderState {
    readonly abstract name: OrderStatus;

    abstract legalTransitions(): string[];

    pay(): void {
        throw Error('cannot transit to pay')
    }

    hold(): void {
        throw Error('cannot transit to hold')
    }

    ship(trackingNumber: string): void {
        throw Error('cannot transit to ship')
    }

    refund(reason: string): void {
        throw Error('cannot transit to refund')
    }

    cancel(reason: string): void {
        throw Error('cannot transit to cancel')
    }

    returnRequest(reason: string): void {
        throw Error('cannot transit to returnRequest')
    }

    deliver(): void {
        throw Error('cannot transit to deliver')
    }

    complete(): void {
        throw Error('cannot transit to complete')
    }
}

// Final state
class CancelledOrderState extends BaseOrderState {
    readonly name = OrderStatus.cancelled;

    legalTransitions(): string[] {
        return []
    }

    constructor(
        private order: Order
    ) {
        super();
    }
}

// Final state
class CompletedOrderState extends BaseOrderState {
    readonly name = OrderStatus.completed;

    legalTransitions(): string[] {
        return []
    }

    constructor(
        private order: Order
    ) {
        super();
    }
}

// Final state
class RefundedOrderState extends BaseOrderState {
    readonly name = OrderStatus.refunded;

    legalTransitions(): string[] {
        return []
    }

    constructor(
        private order: Order
    ) {
        super();
    }
}

class ReturnRequestOrderState extends BaseOrderState {
    readonly name = OrderStatus.returnRequest;

    legalTransitions(): string[] {
        return [
            OrderStatus.refunded,
        ]
    }

    constructor(
        private order: Order
    ) {
        super();
    }

    refund(reason: string): void {
        console.log(`Order [${this.order.id}] refunded, reason: [${reason}]`);
        this.order.changeState(new RefundedOrderState(this.order));
    }
}

class DeliveredOrderState extends BaseOrderState {
    readonly name = OrderStatus.delivered;
    private deliveredAt = new Date();

    legalTransitions(): string[] {
        return [
            OrderStatus.completed,
        ]
    }

    constructor(
        private order: Order
    ) {
        super();
    }

    complete(): void {
        const daysSinceDelivery = (Date.now() - this.deliveredAt.getTime());
        if (daysSinceDelivery < 7) {
            throw new Error(`return window not expired (${7 - daysSinceDelivery} days remaining)`);
        }

        console.log(`Order [${this.order.id}] completed!`);
        this.order.changeState(new CompletedOrderState(this.order));
    }
}

class ShippedOrderState extends BaseOrderState {
    readonly name = OrderStatus.shipped;

    legalTransitions(): string[] {
        return [
            OrderStatus.returnRequest,
            OrderStatus.delivered,
        ]
    }

    constructor(
        private order: Order
    ) {
        super();
    }

    returnRequest(reason: string): void {
        console.log(`Order [${this.order.id}] returned, reason: [${reason}]`);
        this.order.changeState(new ReturnRequestOrderState(this.order));
    }

    deliver(): void {
        console.log(`Order [${this.order.id}] delivered`);
        this.order.changeState(new DeliveredOrderState(this.order));

    }
}

class OnHoldOrderState extends BaseOrderState {
    readonly name = OrderStatus.onHold;

    legalTransitions(): string[] {
        return [
            OrderStatus.paid,
        ]
    }

    constructor(
        private order: Order
    ) {
        super();
    }

    pay(): void {
        console.log(`Order [${this.order.id}], payment confirmed`);
        this.order.changeState(new PaidOrderState(this.order));
    }
}


class PaidOrderState extends BaseOrderState {
    readonly name = OrderStatus.paid;

    legalTransitions(): string[] {
        return [
            OrderStatus.shipped,
            OrderStatus.refunded,
            OrderStatus.onHold,
        ]
    }

    constructor(
        private order: Order
    ) {
        super();
    }

    ship(trackingNumber: string): void {
        console.log(`Order [${this.order.id}] shipping with tracking number [${trackingNumber}]`);
        this.order.changeState(new ShippedOrderState(this.order))
    }

    refund(reason: string): void {
        console.log(`Order [${this.order.id}] refunded, reason: [${reason}]`);
        this.order.changeState(new RefundedOrderState(this.order))
    }

    hold(): void {
        console.log(`Order [${this.order.id}] keept on hold...`);
        this.order.changeState(new OnHoldOrderState(this.order))
    }

}

class CreatedOrderState extends BaseOrderState {
    readonly name = OrderStatus.created;

    legalTransitions(): string[] {
        return [
            OrderStatus.paid,
            OrderStatus.cancelled,
        ]
    }

    constructor(
        private order: Order
    ) {
        super();
    }

    pay(): void {
        console.log(`Order [${this.order.id}], payment confirmed`);
        this.order.changeState(new PaidOrderState(this.order));
    }

    cancel(reason: string): void {
        console.log(`Order [${this.order.id}] cancelled, reason: [${reason}]`);
        this.order.changeState(new CancelledOrderState(this.order));
    }
}


// ─── Test helpers ─────────────────────────────────────────────────────────────

let passCount = 0;
let failCount = 0;

function expectThrow(label: string, fn: () => void) {
    try {
        fn();
        console.error(`  FAIL: ${label} — expected throw, but didn't`);
        failCount++;
    } catch (e) {
        console.log(`  ✓ ${label} — threw: "${(e as Error).message}"`);
        passCount++;
    }
}

function expectState(label: string, order: Order, expected: OrderStatus) {
    if (order.currentState === expected) {
        console.log(`  ✓ ${label} — state is ${expected}`);
        passCount++;
    } else {
        console.error(`  FAIL: ${label} — expected ${expected}, got ${order.currentState}`);
        failCount++;
    }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

function main() {
    console.log('=== Test 1: Happy path (CREATED → DELIVERED) ===');
    // Stops at DELIVERED. Completion has a 7-day window — tested separately in Test 14.
    const o1 = new Order('order-1');
    expectState('initial state', o1, OrderStatus.created);
    o1.pay();        expectState('after pay',     o1, OrderStatus.paid);
    o1.ship('T-1');  expectState('after ship',    o1, OrderStatus.shipped);
    o1.deliver();    expectState('after deliver', o1, OrderStatus.delivered);

    console.log('\n=== Test 2: Cancel from CREATED ===');
    const o2 = new Order('order-2');
    o2.cancel('changed mind');
    expectState('after cancel', o2, OrderStatus.cancelled);

    console.log('\n=== Test 3: Refund from PAID ===');
    const o3 = new Order('order-3');
    o3.pay();
    o3.refund('product unavailable');
    expectState('after refund', o3, OrderStatus.refunded);

    console.log('\n=== Test 4: Refund through return request (full branch) ===');
    const o4 = new Order('order-4');
    o4.pay();
    o4.ship('T-4');
    o4.returnRequest('wrong size');
    expectState('after returnRequest', o4, OrderStatus.returnRequest);
    o4.refund('return approved');
    expectState('after refund',        o4, OrderStatus.refunded);

    console.log('\n=== Test 5: ON_HOLD branch (PAID → ON_HOLD → PAID → SHIPPED) ===');
    const o5 = new Order('order-5');
    o5.pay();
    expectState('after pay',  o5, OrderStatus.paid);
    o5.hold();
    expectState('after hold', o5, OrderStatus.onHold);    // ← will fail if OnHoldOrderState.name is wrong
    o5.pay();   // resume
    expectState('after resume (pay from ON_HOLD)', o5, OrderStatus.paid);
    o5.ship('T-5');
    expectState('after ship', o5, OrderStatus.shipped);

    console.log('\n=== Test 6: Original illegal transitions ===');
    expectThrow('CANCELLED.pay()',            () => { const o = new Order('o6a'); o.cancel('x'); o.pay(); });
    expectThrow('CREATED.ship()',             () => { const o = new Order('o6b'); o.ship('T'); });
    expectThrow('CREATED.complete()',         () => { const o = new Order('o6c'); o.complete(); });
    expectThrow('PAID.pay() (already paid)',  () => { const o = new Order('o6d'); o.pay(); o.pay(); });
    expectThrow('SHIPPED.cancel()',           () => { const o = new Order('o6e'); o.pay(); o.ship('T'); o.cancel('late'); });
    expectThrow('REFUNDED.deliver()',         () => { const o = new Order('o6f'); o.pay(); o.refund('x'); o.deliver(); });
    expectThrow('CREATED.returnRequest()',    () => { const o = new Order('o6g'); o.returnRequest('?'); });

    console.log('\n=== Test 7: Terminal states refuse ALL transitions ===');
    // CANCELLED, COMPLETED, REFUNDED — each must throw on every transition.
    const terminals: Array<{ name: string; build: () => Order }> = [
        { name: 'CANCELLED', build: () => { const o = new Order('t-c');  o.cancel('x'); return o; } },
        { name: 'COMPLETED', build: () => { const o = new Order('t-cp'); o.pay(); o.ship('T'); o.deliver(); o.complete(); return o; } },
        { name: 'REFUNDED',  build: () => { const o = new Order('t-r');  o.pay(); o.refund('x'); return o; } },
    ];

    const transitions: Array<[string, (o: Order) => void]> = [
        ['pay',           o => o.pay()],
        ['hold',          o => o.hold()],
        ['ship',          o => o.ship('T')],
        ['cancel',        o => o.cancel('x')],
        ['refund',        o => o.refund('x')],
        ['returnRequest', o => o.returnRequest('x')],
        ['deliver',       o => o.deliver()],
        ['complete',      o => o.complete()],
    ];

    for (const t of terminals) {
        for (const [name, fn] of transitions) {
            expectThrow(`${t.name} refuses ${name}()`, () => fn(t.build()));
        }
    }

    console.log('\n=== Test 8: complete() must come from DELIVERED only ===');
    expectThrow('cannot complete from PAID',           () => { const o = new Order('c-1'); o.pay(); o.complete(); });
    expectThrow('cannot complete from SHIPPED',        () => { const o = new Order('c-2'); o.pay(); o.ship('T'); o.complete(); });
    expectThrow('cannot complete from RETURN_REQUEST', () => { const o = new Order('c-3'); o.pay(); o.ship('T'); o.returnRequest('x'); o.complete(); });

    console.log('\n=== Test 9: ship() must come from PAID only ===');
    expectThrow('cannot ship from SHIPPED (already shipped)', () => { const o = new Order('s-1'); o.pay(); o.ship('T1'); o.ship('T2'); });
    expectThrow('cannot ship from DELIVERED',                 () => { const o = new Order('s-2'); o.pay(); o.ship('T'); o.deliver(); o.ship('T2'); });
    expectThrow('cannot ship from RETURN_REQUEST',            () => { const o = new Order('s-3'); o.pay(); o.ship('T'); o.returnRequest('x'); o.ship('T2'); });
    expectThrow('cannot ship from ON_HOLD',                   () => { const o = new Order('s-4'); o.pay(); o.hold(); o.ship('T'); });

    console.log('\n=== Test 10: returnRequest() only from SHIPPED ===');
    expectThrow('cannot returnRequest from PAID',      () => { const o = new Order('r-1'); o.pay(); o.returnRequest('x'); });
    expectThrow('cannot returnRequest from DELIVERED', () => { const o = new Order('r-2'); o.pay(); o.ship('T'); o.deliver(); o.returnRequest('x'); });
    expectThrow('cannot returnRequest from ON_HOLD',   () => { const o = new Order('r-3'); o.pay(); o.hold(); o.returnRequest('x'); });

    console.log('\n=== Test 11: deliver() only from SHIPPED ===');
    expectThrow('cannot deliver from CREATED',                  () => { const o = new Order('d-1'); o.deliver(); });
    expectThrow('cannot deliver from PAID',                     () => { const o = new Order('d-2'); o.pay(); o.deliver(); });
    expectThrow('cannot deliver from DELIVERED (re-deliver)',   () => { const o = new Order('d-3'); o.pay(); o.ship('T'); o.deliver(); o.deliver(); });
    expectThrow('cannot deliver from ON_HOLD',                  () => { const o = new Order('d-4'); o.pay(); o.hold(); o.deliver(); });

    console.log('\n=== Test 12: hold() only from PAID ===');
    expectThrow('cannot hold from CREATED',   () => { const o = new Order('h-1'); o.hold(); });
    expectThrow('cannot hold from SHIPPED',   () => { const o = new Order('h-2'); o.pay(); o.ship('T'); o.hold(); });
    expectThrow('cannot hold from DELIVERED', () => { const o = new Order('h-3'); o.pay(); o.ship('T'); o.deliver(); o.hold(); });
    expectThrow('cannot hold from ON_HOLD (already on hold)', () => { const o = new Order('h-4'); o.pay(); o.hold(); o.hold(); });

    console.log('\n=== Test 13: Orders are independent (no shared state) ===');
    const a = new Order('parallel-a');
    const b = new Order('parallel-b');
    a.pay();
    b.cancel('changed mind');
    a.ship('TRACK-A');
    expectState('order a is SHIPPED', a, OrderStatus.shipped);
    expectState('order b is CANCELLED', b, OrderStatus.cancelled);
    expectThrow('paying a CANCELLED order does not affect another', () => b.pay());
    a.deliver();
    expectState('order a is DELIVERED', a, OrderStatus.delivered);
    expectState('order b is still CANCELLED', b, OrderStatus.cancelled);

    console.log('\n=== Test 14: 7-day return window on DELIVERED.complete() ===');
    // Within the window: complete() throws.
    expectThrow('cannot complete immediately after delivery (within window)', () => {
        const o = new Order('w-1');
        o.pay(); o.ship('T'); o.deliver();
        o.complete();
    });

    // After 8 days (faked via Date.now monkey-patch): complete() succeeds.
    const realNow = Date.now;
    const o14 = new Order('w-2');
    o14.pay(); o14.ship('T'); o14.deliver();
    Date.now = () => realNow() + 8 * 86_400_000;   // fast-forward 8 days
    try {
        o14.complete();
        expectState('completes after return window', o14, OrderStatus.completed);
    } catch (e) {
        console.error(`  FAIL: complete() should succeed after 8 days, but threw: "${(e as Error).message}"`);
        failCount++;
    } finally {
        Date.now = realNow;   // restore the clock no matter what
    }

    console.log('\n=== Summary ===');
    console.log(`  passed: ${passCount}`);
    console.log(`  failed: ${failCount}`);
    if (failCount === 0) console.log('  All tests passed ✓');
}

main();