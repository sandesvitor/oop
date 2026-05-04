/*
Problem 6 — Event-Driven Cart with Observers (Observer Pattern + I + O)

Domain: A shopping cart broadcasts changes so multiple unrelated systems can react. The cart's
job is to manage items; everything that needs to *react* to cart changes lives elsewhere and
listens for events.

Events the cart emits:
    - ItemAdded         { item: CartItem, cart: Cart }
    - ItemRemoved       { item: CartItem, cart: Cart }
    - CartCleared       { cart: Cart }
    - CheckedOut        { total: number, cart: Cart }

Subscribers (each cares about a different subset of events):
    - AnalyticsTracker     — listens to ALL events; logs them for funnel analysis.
    - InventoryReserver    — listens to ItemAdded (reserve stock) and ItemRemoved (release stock).
                             Doesn't care about CartCleared or CheckedOut.
    - RecommendationEngine — listens only to ItemAdded; logs "you might also like..." suggestions.
    - AuditLog             — listens to ALL events; persists timestamped records.
    - AbandonedCartMailer  — (advanced) listens to ItemAdded but cancels its scheduled email if
                             CheckedOut fires within 24h.

Rules:
    - Cart MUST NOT know any subscriber exists. It only knows about an event bus / dispatcher.
    - Subscribers register at startup; cart fires events to all interested subscribers.
    - Different subscribers care about different events. Don't force every subscriber to
      implement empty handlers for events it doesn't care about.
    - Adding a new subscriber type (e.g., a fraud detector that watches CheckedOut) must NOT
      modify Cart, EventBus, or any existing subscriber.

SOLID constraints:
    - Observer Pattern — Cart emits events; an event bus dispatches to interested subscribers.
      The cart's responsibility ends at "fire the event."
    - O — New subscriber = new class. Zero edits to Cart or to the event bus.
    - I — A subscriber listens only to events it cares about. The bus should NOT force a fat
      interface like `Subscriber.onAdded()`, `onRemoved()`, `onCleared()`, `onCheckedOut()`
      with three empty stubs per implementation. Two clean designs:
          (a) Per-event interfaces: `ItemAddedListener { handle(e: ItemAdded): void }`,
              `CheckedOutListener { handle(e: CheckedOut): void }`, etc.
              Subscribers implement only the listeners they care about.
          (b) Generic typed bus: `bus.subscribe<ItemAdded>('itemAdded', handler)` — subscribers
              register handlers per event type, no interfaces required.
      Pick one. Both are ISP-clean.
    - D — Cart depends on an `EventBus` abstraction, never on concrete subscribers. The bus is
      injected at construction; in main(), you wire it up with all the subscribers.
    - S — Three responsibilities, three classes:
          Cart manages items.
          EventBus dispatches events.
          Subscribers react.

Trap to avoid: Cart calling `analytics.track()` or `inventory.reserve()` directly. Even if you
inject Analytics and Inventory into Cart, you've bound Cart to those concerns forever — adding
a new reaction means editing Cart. The Observer pattern moves the binding to runtime: the cart
doesn't even know who's listening.

Hint: a clean shape (option b — generic typed bus):

    type EventMap = {
        'itemAdded':   { item: CartItem; cart: Cart };
        'itemRemoved': { item: CartItem; cart: Cart };
        'cartCleared':{ cart: Cart };
        'checkedOut': { total: number; cart: Cart };
    };

    class EventBus {
        private listeners = new Map<keyof EventMap, Array<(e: any) => void>>();

        on<K extends keyof EventMap>(event: K, handler: (e: EventMap[K]) => void): void { ... }
        emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void { ... }
    }

    class Cart {
        constructor(private bus: EventBus) {}
        addItem(item: CartItem) {
            this.items.push(item);
            this.bus.emit('itemAdded', { item, cart: this });
        }
        // ...
    }

    // in main():
    const bus = new EventBus();
    bus.on('itemAdded',   e => analytics.itemAdded(e.item));
    bus.on('itemAdded',   e => inventory.reserve(e.item));
    bus.on('itemRemoved', e => inventory.release(e.item));
    bus.on('checkedOut',  e => analytics.checkout(e.total));
    const cart = new Cart(bus);

The cart fires events. The bus routes. Subscribers do their thing. Zero coupling.

Try this after the basic flow works:
    - Add a FraudDetector that listens to CheckedOut. Verify Cart doesn't change.
    - Implement AbandonedCartMailer: schedule an email on ItemAdded, cancel it on CheckedOut.
      (Use setTimeout for the schedule; clearTimeout to cancel.) Notice how naturally async
      reactions fit when subscribers are independent.
    - Make a subscriber THROW. Decide: should the bus catch and continue, or propagate? This is
      a real production design call — what's your policy?

---

- S — Single Responsibility Principle: a class should have one reason to change (one responsibility, one actor it answers to).
- O — Open/Closed Principle: open for extension, closed for modification (add new behavior via new code, not by editing existing code).
- L — Liskov Substitution Principle: subtypes must be usable anywhere their parent type is, without breaking expectations.
- I — Interface Segregation Principle: clients shouldn't be forced to depend on methods they don't use (prefer many small interfaces over one fat one).
- D — Dependency Inversion Principle: depend on abstractions, not on concrete implementations (high-level modules don't import low-level details).

*/

console.log("Problem 6 — implement the event-driven cart here");
