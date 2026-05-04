"""
Problem 4 — Order Lifecycle State Machine (State Pattern + L + O)

Domain: An Order moves through a lifecycle:
    CREATED → PAID → SHIPPED → DELIVERED → COMPLETED
With branches:
    CREATED can also → CANCELLED
    PAID can also → REFUNDED
    PAID can also → ON_HOLD → PAID (resume)
    SHIPPED can also → RETURN_REQUEST → REFUNDED

Different states allow different transitions and may carry state-specific data:
    - SHIPPED needs a tracking number
    - REFUNDED, CANCELLED need a reason
    - DELIVERED can be COMPLETED only after a 7-day return window

SOLID constraints:
    - State Pattern — Each state is its own class. Order delegates transitions to its current state.
    - L — Every state implements the same transition contract; substituting one for another must
          not surprise callers (terminal states refuse all transitions consistently).
    - O — Adding a new state = new class only.
    - S — Order holds the data; State holds the rules.
    - D — Order depends on the State abstraction, not on concrete states.

Trap to avoid: a single Order.transition(new_status) method with a giant switch deciding what's
legal from where. The State pattern replaces that switch with polymorphism — each state class
encapsulates its own rules.

---

- S — Single Responsibility Principle.
- O — Open/Closed Principle.
- L — Liskov Substitution Principle.
- I — Interface Segregation Principle.
- D — Dependency Inversion Principle.
"""

from __future__ import annotations

import time
from abc import ABC, abstractmethod
from enum import Enum


class OrderStatus(Enum):
    CREATED = "CREATED"
    PAID = "PAID"
    CANCELLED = "CANCELLED"
    REFUNDED = "REFUNDED"
    SHIPPED = "SHIPPED"
    RETURN_REQUEST = "RETURN_REQUEST"
    COMPLETED = "COMPLETED"
    DELIVERED = "DELIVERED"
    ON_HOLD = "ON_HOLD"


# ─── State interface (every state has every method) ───────────────────────────

class OrderState(ABC):
    name: OrderStatus

    @abstractmethod
    def legal_transitions(self) -> list[OrderStatus]: ...

    def pay(self) -> None: raise RuntimeError("cannot transit to pay")
    def hold(self) -> None: raise RuntimeError("cannot transit to hold")
    def ship(self, tracking_number: str) -> None: raise RuntimeError("cannot transit to ship")
    def cancel(self, reason: str) -> None: raise RuntimeError("cannot transit to cancel")
    def refund(self, reason: str) -> None: raise RuntimeError("cannot transit to refund")
    def return_request(self, reason: str) -> None: raise RuntimeError("cannot transit to return_request")
    def deliver(self) -> None: raise RuntimeError("cannot transit to deliver")
    def complete(self) -> None: raise RuntimeError("cannot transit to complete")


# ─── Order delegates to current state ─────────────────────────────────────────

class Order:
    def __init__(self, order_id: str):
        self.id = order_id
        self._state: OrderState = CreatedOrderState(self)

    @property
    def current_state(self) -> OrderStatus:
        return self._state.name

    def change_state(self, next_state: OrderState) -> None:
        # Internal: only state classes should call this.
        self._state = next_state

    def pay(self) -> None: self._state.pay()
    def hold(self) -> None: self._state.hold()
    def ship(self, tracking_number: str) -> None: self._state.ship(tracking_number)
    def cancel(self, reason: str) -> None: self._state.cancel(reason)
    def refund(self, reason: str) -> None: self._state.refund(reason)
    def return_request(self, reason: str) -> None: self._state.return_request(reason)
    def deliver(self) -> None: self._state.deliver()
    def complete(self) -> None: self._state.complete()


# ─── Concrete states ──────────────────────────────────────────────────────────

class CreatedOrderState(OrderState):
    name = OrderStatus.CREATED

    def __init__(self, order: Order):
        self._order = order

    def legal_transitions(self) -> list[OrderStatus]:
        return [OrderStatus.PAID, OrderStatus.CANCELLED]

    def pay(self) -> None:
        print(f"Order [{self._order.id}], payment confirmed")
        self._order.change_state(PaidOrderState(self._order))

    def cancel(self, reason: str) -> None:
        print(f"Order [{self._order.id}] cancelled, reason: [{reason}]")
        self._order.change_state(CancelledOrderState(self._order))


class PaidOrderState(OrderState):
    name = OrderStatus.PAID

    def __init__(self, order: Order):
        self._order = order

    def legal_transitions(self) -> list[OrderStatus]:
        return [OrderStatus.SHIPPED, OrderStatus.REFUNDED, OrderStatus.ON_HOLD]

    def ship(self, tracking_number: str) -> None:
        print(f"Order [{self._order.id}] shipping with tracking number [{tracking_number}]")
        self._order.change_state(ShippedOrderState(self._order))

    def refund(self, reason: str) -> None:
        print(f"Order [{self._order.id}] refunded, reason: [{reason}]")
        self._order.change_state(RefundedOrderState(self._order))

    def hold(self) -> None:
        print(f"Order [{self._order.id}] kept on hold...")
        self._order.change_state(OnHoldOrderState(self._order))


class OnHoldOrderState(OrderState):
    name = OrderStatus.ON_HOLD

    def __init__(self, order: Order):
        self._order = order

    def legal_transitions(self) -> list[OrderStatus]:
        return [OrderStatus.PAID]

    def pay(self) -> None:
        print(f"Order [{self._order.id}] resumed (back to PAID)")
        self._order.change_state(PaidOrderState(self._order))


class ShippedOrderState(OrderState):
    name = OrderStatus.SHIPPED

    def __init__(self, order: Order):
        self._order = order

    def legal_transitions(self) -> list[OrderStatus]:
        return [OrderStatus.DELIVERED, OrderStatus.RETURN_REQUEST]

    def return_request(self, reason: str) -> None:
        print(f"Order [{self._order.id}] return requested, reason: [{reason}]")
        self._order.change_state(ReturnRequestOrderState(self._order))

    def deliver(self) -> None:
        print(f"Order [{self._order.id}] delivered")
        self._order.change_state(DeliveredOrderState(self._order))


class DeliveredOrderState(OrderState):
    name = OrderStatus.DELIVERED

    def __init__(self, order: Order):
        self._order = order
        self._delivered_at = time.time()  # epoch seconds

    def legal_transitions(self) -> list[OrderStatus]:
        return [OrderStatus.COMPLETED]

    def complete(self) -> None:
        days_since = (time.time() - self._delivered_at) / 86400
        if days_since < 7:
            raise RuntimeError(
                f"return window not expired ({7 - days_since:.2f} days remaining)"
            )
        print(f"Order [{self._order.id}] completed!")
        self._order.change_state(CompletedOrderState(self._order))


class ReturnRequestOrderState(OrderState):
    name = OrderStatus.RETURN_REQUEST

    def __init__(self, order: Order):
        self._order = order

    def legal_transitions(self) -> list[OrderStatus]:
        return [OrderStatus.REFUNDED]

    def refund(self, reason: str) -> None:
        print(f"Order [{self._order.id}] refunded, reason: [{reason}]")
        self._order.change_state(RefundedOrderState(self._order))


# Terminal states — inherit default-throw behavior for everything.
class CancelledOrderState(OrderState):
    name = OrderStatus.CANCELLED

    def __init__(self, order: Order):
        self._order = order

    def legal_transitions(self) -> list[OrderStatus]:
        return []


class RefundedOrderState(OrderState):
    name = OrderStatus.REFUNDED

    def __init__(self, order: Order):
        self._order = order

    def legal_transitions(self) -> list[OrderStatus]:
        return []


class CompletedOrderState(OrderState):
    name = OrderStatus.COMPLETED

    def __init__(self, order: Order):
        self._order = order

    def legal_transitions(self) -> list[OrderStatus]:
        return []


# ─── Composition root / smoke test ────────────────────────────────────────────

def main() -> None:
    print("=== Happy path through DELIVERED ===")
    o = Order("order-1")
    print(f"  state: {o.current_state}")
    o.pay()
    o.ship("TRACK-1")
    o.deliver()
    print(f"  state: {o.current_state}")

    print("\n=== Cancellation branch ===")
    o2 = Order("order-2")
    o2.cancel("changed mind")
    print(f"  state: {o2.current_state}")

    print("\n=== ON_HOLD round-trip ===")
    o3 = Order("order-3")
    o3.pay()
    o3.hold()
    print(f"  state: {o3.current_state}")
    o3.pay()  # resume
    print(f"  state: {o3.current_state}")

    print("\n=== Illegal transition ===")
    try:
        Order("order-4").ship("nope")
    except RuntimeError as e:
        print(f"  ✓ correctly rejected: {e}")

    print("\n=== 7-day return window ===")
    o5 = Order("order-5")
    o5.pay()
    o5.ship("T")
    o5.deliver()
    try:
        o5.complete()
    except RuntimeError as e:
        print(f"  ✓ window enforced: {e}")


if __name__ == "__main__":
    main()
