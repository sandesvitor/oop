# SOLID & Design Patterns — A Practice Repository

A study repository for learning **SOLID principles** and core **design patterns** through progressively challenging exercises. Each problem is implemented in **both TypeScript and Python** so you can practice in either language and see how the same architectural lesson translates across syntax.

Each problem isolates one or two SOLID principles and tests a related design pattern. The goal is **architecture**: code that makes adding new behavior cheap and modifying existing behavior unnecessary.

---

## Table of contents

- [How to use this repo](#how-to-use-this-repo)
- [Setup](#setup)
- [SOLID — glossary](#solid--glossary)
- [Repository structure](#repository-structure)
- [Problems](#problems)
  - [Problem 1 — Notification Dispatcher](#problem-1--notification-dispatcher)
  - [Problem 2 — Discount Engine](#problem-2--discount-engine)
  - [Problem 3 — Report Exporter](#problem-3--report-exporter)
  - [Problem 4 — Order Lifecycle State Machine](#problem-4--order-lifecycle-state-machine)
  - [Problem 5 — Payment Gateway Adapters](#problem-5--payment-gateway-adapters)
  - [Problem 6 — Event-Driven Cart](#problem-6--event-driven-cart)
- [Patterns observed across problems](#patterns-observed-across-problems)
- [Suggested study path](#suggested-study-path)

---

## How to use this repo

1. Read the spec at the top of each `src/problemN/main.ts` (or `main.py`) file. Both files share the same spec — pick whichever language you're practicing in. The spec describes the domain, the rules, the SOLID constraints, and a "trap to avoid".
2. **Try implementing it yourself before peeking at any solution.** The point of the exercise is to feel the design pressure, not to memorize the answer.
3. Run with `npm run N` for TypeScript or `npm run Npy` for Python (e.g. `npm run 1` or `npm run 1py`).
4. After your first iteration, evaluate against these questions:
   - Could you add a new variant (a new channel, discount, format, payment provider) without touching existing classes? **OCP**
   - Does each class have a single reason to change? **SRP**
   - Could you swap any implementation for another without rewriting the caller? **DIP**
   - Are interfaces narrow enough that no implementation has stub methods it doesn't need? **ISP**
   - Are subclasses safely substitutable everywhere their parent type appears? **LSP**

If the answer to any of those is "no", iterate. Most real-world code lives in iteration #3 or #4, not #1.

The TypeScript and Python versions of each problem implement the same architecture and produce functionally equivalent output. **Pick one language to start, then re-do the same problem in the other** — translating your own solution between languages is one of the fastest ways to internalize what the architecture really *is* (versus what's syntactic noise).

---

## Setup

### Prerequisites

| Language | Required | Notes |
|---|---|---|
| **TypeScript** | Node.js (any recent version) | `npm install` pulls in `typescript` and `@types/node` |
| **Python** | Python 3.10+ | Standard library only — no third-party packages. `pyproject.toml` declares the language version. |

The repo includes a `.tool-versions` file pinning `python 3.10.12` for `asdf` users. If you don't use `asdf`, ensure `python3` is on your `PATH`.

### Install

Run **one** of these (depending on which language(s) you'll practice in):

```bash
# Install for TypeScript
npm install

# Install for Python
# Nothing to install — standard library only.
# pyproject.toml declares Python 3.10+ as the runtime requirement.
```

Both can coexist — installing the TS toolchain doesn't affect the Python side, and vice versa.

### Run

Each problem can be run in either language:

```bash
# TypeScript (compiles via tsc, then runs with Node)
npm run 1     # Problem 1 — Notification Dispatcher
npm run 2     # Problem 2 — Discount Engine
npm run 3     # Problem 3 — Report Exporter
npm run 4     # Problem 4 — Order Lifecycle
npm run 5     # Problem 5 — Payment Gateway Adapters
npm run 6     # Problem 6 — Event-Driven Cart

# Python (runs main.py directly with python3)
npm run 1py
npm run 2py
npm run 3py
npm run 4py
npm run 5py
npm run 6py
```

You can also invoke Python directly without going through `npm`:

```bash
python3 src/problem1/main.py
```

---

## SOLID — glossary

| Letter | Name | One-line summary |
|---|---|---|
| **S** | Single Responsibility | A class should have one reason to change — one responsibility, one actor it answers to. |
| **O** | Open/Closed | Open for extension, closed for modification — add new behavior via new code, not by editing existing code. |
| **L** | Liskov Substitution | Subtypes must be usable anywhere their parent type is, without breaking expectations. |
| **I** | Interface Segregation | Clients shouldn't be forced to depend on methods they don't use — prefer many small interfaces over one fat one. |
| **D** | Dependency Inversion | Depend on abstractions, not on concrete implementations — high-level modules don't import low-level details. |

---

## Repository structure

```
oop/
├── package.json            npm scripts that run both TS (tsc + node) and Python (python3)
├── tsconfig.json           TypeScript compiler config
├── pyproject.toml          Python project metadata (Python 3.10+, no third-party deps)
├── .tool-versions          asdf pin for Python 3.10.12
├── README.md
└── src/
    ├── problem1/           Notification Dispatcher       (DIP + OCP + SRP)
    │   ├── main.ts
    │   └── main.py
    ├── problem2/           Discount Engine               (Strategy + OCP + ISP)
    │   ├── main.ts
    │   └── main.py
    ├── problem3/           Report Exporter               (SRP + DIP, orthogonal axes)
    │   ├── main.ts
    │   └── main.py
    ├── problem4/           Order Lifecycle               (State + LSP)
    │   ├── main.ts
    │   └── main.py
    ├── problem5/           Payment Gateway Adapters      (Adapter + DIP + ISP)
    │   ├── main.ts
    │   └── main.py
    └── problem6/           Event-Driven Cart             (Observer + ISP + OCP)
        └── main.ts         (main.py to be added when this problem is implemented)
```

Each problem's `main.ts` and `main.py` share the same spec docstring at the top, and implement the same architecture. Idioms differ (`@dataclass` vs class properties, `ABC` vs `interface`, etc.) but the SOLID lesson is identical.

---

## Problems

### Problem 1 — Notification Dispatcher

**Domain.** A `User` should receive notifications when something happens (e.g., "your order shipped"). Each user has preferences: email, SMS, push, Slack — or any combination.

**Principles tested.**
- **DIP** — `OrderService` depends only on a `NotificationDispatcher` abstraction. It never imports `EmailNotifier`, `SMSNotifier`, etc.
- **OCP** — Adding a new channel (Slack) requires zero edits to `OrderService`, `User`, or any existing notifier — only a new class plus a wiring line in `main()`.
- **SRP** — Formatting the message and delivering it are different responsibilities. Each notifier owns its channel-specific format.

**Architecture.**

```
OrderService ──► NotificationDispatcher ──► Map<ChannelType, Notifier>
                                              │
                              ┌───────────────┼───────────────┐
                              ▼               ▼               ▼
                        EmailNotifier  SMSNotifier    SlackNotifier
                                                            │
                                                            ▼
                                                       SlackClient   (DIP doubled-down:
                                                            │         the notifier depends
                                                       MockSlackClient on a client abstraction)
```

**Trap avoided.** No `if channel == 'email'` (or `if (channel === 'email')`) outside the composition root. Channel-specific behavior lives inside its channel class.

**Try this.** Add a `SlackNotifier` and verify your existing classes stay untouched. Add per-user contact details (e.g., `slackChannelID`) and validate the configuration *at construction time* — push errors to setup, not delivery.

**Reference solutions:** [`src/problem1/main.ts`](src/problem1/main.ts) — [`src/problem1/main.py`](src/problem1/main.py)

---

### Problem 2 — Discount Engine

**Domain.** A shopping cart accumulates items. Multiple discount rules can apply: percentage, fixed amount, member-only, coupon, "buy 2 get 1 free" on a category. Discounts stack, and **order matters** (item-level discounts before total-level discounts).

**Principles tested.**
- **OCP** — Each discount is its own class. Adding "free shipping over U$200" is a new class with its own priority — no edits to existing discounts or to the orchestrator.
- **ISP** — Discounts that need a `User`, a `Coupon`, or a target category receive them via constructor injection — they're not all bolted onto a fat base interface.
- **SRP** — `Cart` computes its raw subtotal. A separate `PricingOrchestrator` decides how discounts compose. Discounts compute their own amounts. Three responsibilities, three classes.

**Architecture.**

```
Cart.rawTotal()  ──►  PricingOrchestrator  ──►  DiscountStrategy[]
                            │ sort by priority      │
                            │                       ▼
                            │             ┌─────────┴──────────────┬──────────┐
                            │             ▼                        ▼          ▼
                            │      BOGODiscount(cat)  PercentageDiscount  Coupon... etc
                            │      priority=5         priority=10         priority=30
                            ▼
                       final total
```

**Trap avoided.** No `type` field on the strategy + filter/switch in the orchestrator. **Priority numbers** carried by each strategy let the orchestrator be ordering-agnostic. Adding a new discount = pick its number; orchestrator code never changes.

**Key idiom learned (BOGO).** When you need per-unit reasoning over items with `quantity > 1`:

```ts
// TypeScript
const unitPrices = cart.items
    .filter(i => i.category === this.targetCategory)
    .flatMap(i => Array(i.quantity).fill(i.basePrice))
    .sort((a, b) => a - b);

const freebies = Math.floor(unitPrices.length / 3);
return unitPrices.slice(0, freebies).reduce((sum, p) => sum + p, 0);
```

```python
# Python
unit_prices = sorted(
    price
    for item in cart.items
    if item.category == self._target_category
    for price in [item.base_price] * item.quantity
)
freebies = floor(len(unit_prices) / 3)
return sum(unit_prices[:freebies])
```

Both expand `(qty, price)` lines into a flat list of unit prices, sort ascending, and sum the cheapest N. TypeScript's `flatMap + Array(n).fill(x)` mirrors Python's nested generator with `[price] * quantity`. **Same logic in either language, no manual `for` loops, no off-by-one risks.**

**Reference solutions:** [`src/problem2/main.ts`](src/problem2/main.ts) — [`src/problem2/main.py`](src/problem2/main.py)

---

### Problem 3 — Report Exporter

**Domain.** Generate analytics from `Sale[]`. The result must be available in **multiple formats** (CSV, JSON, table) and persisted to **multiple destinations** (file, S3-mock, stdout). All combinations must work.

**Principles tested.**
- **SRP** — Three responsibilities, three abstractions: `SalesAnalyzer` (compute), `Formatter` (render), `Sink` (deliver).
- **DIP** — `SalesAnalyzer` knows nothing about formats or destinations. `S3Sink` depends on an `S3Client` interface, not a real SDK.
- **OCP** — Adding XML format = one new `Formatter`. Adding email destination = one new `Sink`. Either is a single class, no edits elsewhere.

**The orthogonal pattern (the design lesson of this problem).**

The trap is to write one class per (format × destination) combination — `CsvFileExporter`, `JsonS3Exporter`, etc. With 3 formats × 3 destinations = **9 classes**, all duplicating logic.

The correct decomposition recognizes that format and destination are **independent axes**:

```
                  (Cartesian: 9 classes)              (Orthogonal: 6 classes)

   ┌──────────┬──────────┬──────────┐             Formatters         Sinks
   │ CsvFile  │ CsvS3    │ CsvStdout│             ┌──────────┐      ┌──────────┐
   ├──────────┼──────────┼──────────┤             │ CSV      │      │ File     │
   │ JsonFile │ JsonS3   │JsonStdout│      vs.    │ JSON     │  +   │ S3       │
   ├──────────┼──────────┼──────────┤             │ Table    │      │ Stdout   │
   │TableFile │ TableS3  │TableStd  │             └──────────┘      └──────────┘
   └──────────┴──────────┴──────────┘                       composed at runtime

   Add 1 format: +3 classes                       Add 1 format: +1 class
   Add 1 dest:   +3 classes                       Add 1 dest:   +1 class
   Growth: F × D                                  Growth: F + D
```

**Composition happens in the wiring layer:**

```ts
// TypeScript
new ReportExporter(new CSVFormatter(),  new S3Sink(s3Client), report);
new ReportExporter(new JSONFormatter(), new FileSink('out.json'), report);
new ReportExporter(new TableFormatter(),new StdoutSink(), report);
```

```python
# Python
ReportExporter(CSVFormatter(),   S3Sink(s3),               report)
ReportExporter(JSONFormatter(),  FileSink("out.json"),     report)
ReportExporter(TableFormatter(), StdoutSink(),             report)
```

**Trap avoided.** Coupling format to destination. Whenever two concerns vary independently, **don't multiply them — compose them**.

**Reference solutions:** [`src/problem3/main.ts`](src/problem3/main.ts) — [`src/problem3/main.py`](src/problem3/main.py)

---

### Problem 4 — Order Lifecycle State Machine

**Domain.** An `Order` flows through a lifecycle: `CREATED → PAID → SHIPPED → DELIVERED → COMPLETED` (with `CANCELLED` and `REFUNDED` as alternative paths). Different states allow different transitions and carry different data (a `SHIPPED` order has a tracking number; a `REFUNDED` one carries a refund reason).

**Principles tested.**
- **State pattern** — Each state encapsulates its own transition rules and behavior. The order delegates instead of branching.
- **LSP** — Every state must satisfy the same transition contract; substituting one for another must not surprise the caller.
- **OCP** — Adding a new state (e.g., `ON_HOLD`) shouldn't require modifying existing states.

**Trap to avoid.** A single `Order.transition(new_status)` method with a giant `switch`/`if-elif` chain deciding what's legal. The State pattern replaces that branch with polymorphism — each state class encapsulates its own rules.

**Reference solutions:** [`src/problem4/main.ts`](src/problem4/main.ts) — [`src/problem4/main.py`](src/problem4/main.py)

---

### Problem 5 — Payment Gateway Adapters

**Domain.** Accept payments via Stripe, PayPal, and Pix. Each provider has a different API shape (different field names, currency formats, units). Business code calls one method: `paymentService.charge(order)`.

**Principles tested.**
- **Adapter pattern** — Wrap each provider's quirky API behind a uniform `PaymentGateway` interface. The business code sees only the unified contract.
- **DIP** — `OrderService` depends on `PaymentGateway`, not on Stripe/PayPal/Pix directly.
- **OCP** — Adding Apple Pay = one new adapter, no edits to existing code.

**Trap to avoid.** Passing the raw third-party SDK into business logic and branching on which provider it is. The whole point of an adapter is **translating a foreign API into your domain's contract**.

**Reference solutions:** [`src/problem5/main.ts`](src/problem5/main.ts) — [`src/problem5/main.py`](src/problem5/main.py)

---

### Problem 6 — Event-Driven Cart

**Domain.** A shopping cart broadcasts changes (`ItemAdded`, `ItemRemoved`, `CheckedOut`) to multiple unrelated systems: analytics, inventory, recommendations, audit log. The cart should not know any of these systems exist.

**Principles tested.**
- **Observer pattern** — The cart emits events; subscribers register and react. Decoupled at runtime.
- **ISP** — Different subscribers care about different events. Don't force a fat interface where everyone implements every event handler with empty stubs.
- **OCP** — Adding a new subscriber (e.g., `AbandonedCartEmailer`) doesn't touch the cart.

**Trap to avoid.** `Cart` calling `analytics.track()` or `inventory.reserve()` directly. That couples the cart to infrastructure and prevents new subscribers without code edits.

**Reference solutions:** [`src/problem6/main.ts`](src/problem6/main.ts) — *Python version to be added when this problem is implemented.*

---

## Patterns observed across problems

These recurring ideas show up in multiple problems. Recognizing them is the meta-skill.

### Composition root
The single place — usually `main()` — where concrete classes are instantiated and wired together. **Everywhere else in the code, depend on abstractions.** All six problems use this pattern.

### Strategy pattern
When behavior varies independently of the caller, encapsulate each variation in its own class implementing a common interface. Caller picks one (or multiple) at runtime.
**Used in:** problems 2, 3, 5.

### Anti-pattern: type-tag dispatch
A `type` field on an interface, followed by `if/switch/filter` (TypeScript) or `if/elif/match` (Python) on that field, is a substitute for polymorphism. Replace with separate classes implementing a common interface — let the orchestrator iterate without branching on tags.
**Encountered in:** problem 2 (initial iteration's `DiscountType` enum, later removed).

### Adapter pattern
When external APIs don't match your domain's contract, wrap each one in an adapter that conforms.
**Used in:** problem 5.

### State pattern
When an object's behavior depends on its internal state and the rules are nontrivial, delegate to a state object instead of branching on a status field.
**Used in:** problem 4.

### Observer pattern (pub/sub)
When multiple unrelated systems need to react to the same event, have the source emit events to a list of subscribers — not call each system directly.
**Used in:** problem 6.

### Orthogonal axes
When two concerns vary independently (format × destination, region × tax rule, channel × user), don't enumerate the Cartesian product as classes — compose two abstractions instead. Class count grows additively (`F + D`) instead of multiplicatively (`F × D`).
**Used in:** problem 3.

### DIP layered (multi-level)
You can apply DIP at multiple levels in the same file: a high-level service depends on an abstraction; that abstraction's implementation in turn depends on yet another abstraction (e.g., `SlackNotifier → SlackClient → MockSlackClient`).
**Used in:** problems 1 (Slack/SlackClient), 3 (S3Sink/S3Client), 5 (each gateway/SDK).

---

## Suggested study path

1. **Solve problems in order (1 → 6).** Each builds vocabulary the next assumes.
2. **Read the spec, close the README, and code.** Don't peek at solution sections of other problems' specs. The point is to feel each design tension in your own hands.
3. **Iterate.** Most real designs land at iteration 3-4, not iteration 1. Treat each problem as 2-3 passes.
4. **Force the trap.** After your clean solution, deliberately implement the wrong way (the "trap" mentioned in each spec). Feel why it hurts when you go to extend it.
5. **Add a feature.** For each problem, invent a new variant (a new channel, discount, format, state, gateway, subscriber). Time how many existing files you have to edit. Zero is the goal — that's OCP.
6. **Write the article.** Once you can explain *why* a given design satisfies a given principle in your own words, you've internalized it. Until then, you've only memorized it.

---

## Notes on style

- **No premature abstraction.** Three similar lines beats a flexible "framework" you'll never use. SOLID is about decoupling concerns that *actually* vary, not preparing for hypothetical variation.
- **Interfaces are contracts, not just shapes.** TypeScript enforces structural typing; Python relies on `ABC` + duck typing. The behavioral contract (no mutation, non-negative return, no surprising throws) lives in your head, your docs, and your tests. LSP is mostly an engineering discipline.
- **Composition over inheritance.** All six problems rely on composing small classes via interfaces, not extending base classes. This keeps coupling minimal and substitution easy.

## Language differences worth noticing

When you compare a `main.ts` and `main.py` side by side, notice:

| Concept | TypeScript | Python |
|---|---|---|
| Interface | `interface Foo { ... }` | `class Foo(ABC): @abstractmethod ...` |
| Multi-interface | `class Bar implements Foo, Baz` | `class Bar(Foo, Baz):` (multiple inheritance) |
| Tagged union | `\| { kind: 'a', x } \| { kind: 'b', y }` | Multiple `@dataclass` classes + `Union[...]` |
| Type narrowing | `if (m.kind === 'a') { m.x }` | `if isinstance(m, AClass): m.x` |
| Enums | `enum Foo { a = 'A' }` | `class Foo(Enum): A = "A"` |
| Class fields shorthand | `constructor(public x: number) {}` | `@dataclass\nclass C: x: int` |
| Hash map | `Map<K, V>` | `dict[K, V]` |
| Optional value | `T \| undefined` | `Optional[T]` (alias for `Union[T, None]`) |

The TypeScript version benefits from compile-time checks the type system can enforce; the Python version trades that for cleaner syntax and more flexible duck typing. **The architecture is identical** — that's the whole point.
