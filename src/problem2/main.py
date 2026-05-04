"""
Problem 2 — Discount Engine for a Shopping Cart (Strategy + O + I)

Domain: A Cart has CartItem[]. Apply discounts before checkout. Discount flavors:
    - Percentage off the total (e.g., 10%)
    - Fixed amount off (e.g., U$20)
    - "Buy 2, get 1 free" on a specific category
    - Member-only discount
    - Coupon-based (requires a valid code)

Multiple discounts can stack, and order matters (priority decides).

SOLID constraints:
    - O — Each discount is its own class. Adding a new discount = new class only.
    - I — Discounts that need a User, a Coupon, or a category receive them via constructor —
          they are not bolted onto a fat base interface.
    - S — Cart computes its raw total. PricingOrchestrator decides how discounts compose.
          Discounts compute their own amounts.
    - L — Any DiscountStrategy must be substitutable: returns a non-negative discount amount
          without surprising side effects.

Trap to avoid: a single Discount class with a `type` field and a giant switch — that's the
anti-pattern this exercise targets. Each discount carries its own `priority` so the orchestrator
sorts and applies without branching.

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
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from math import floor


@dataclass
class User:
    name: str
    is_member: bool


@dataclass
class Coupon:
    id: str
    expiration_date_ms: int      # epoch milliseconds
    discount_percentage: float   # 0.0..1.0


class ItemCategory(Enum):
    BAD_AND_BATH = "BAD_AND_BATH"
    FOOD = "FOOD"
    ELECTRONICS = "ELECTRONICS"


@dataclass
class CartItem:
    name: str
    sku: str
    quantity: int
    base_price: float
    category: ItemCategory


@dataclass
class Cart:
    items: list[CartItem] = field(default_factory=list)

    def raw_total(self) -> float:
        return sum(item.base_price * item.quantity for item in self.items)


# ─── Strategy interface ───────────────────────────────────────────────────────

class DiscountStrategy(ABC):
    name: str
    priority: int   # lower = applies earlier

    @abstractmethod
    def calculate(self, cart: Cart, running_total: float) -> float: ...


# ─── Concrete strategies ──────────────────────────────────────────────────────

class PercentageDiscountStrategy(DiscountStrategy):
    name = "PercentageDiscount"
    priority = 10

    def calculate(self, cart: Cart, running_total: float) -> float:
        return running_total * 0.1


class ValentineDaysDiscountStrategy(DiscountStrategy):
    name = "ValentineDaysDiscount"
    priority = 100

    def calculate(self, cart: Cart, running_total: float) -> float:
        return 0 if (running_total - 10) <= 0 else 10


class IsMemberDiscountStrategy(DiscountStrategy):
    name = "IsMemberDiscount"
    priority = 20

    def __init__(self, user: User):
        self._user = user

    def calculate(self, cart: Cart, running_total: float) -> float:
        return running_total * 0.1 if self._user.is_member else 0


class CouponDiscountStrategy(DiscountStrategy):
    name = "CouponDiscount"
    priority = 30

    def __init__(self, coupon: Coupon):
        self._coupon = coupon

    def calculate(self, cart: Cart, running_total: float) -> float:
        now_ms = int(time.time() * 1000)
        if self._coupon.expiration_date_ms < now_ms:
            return 0
        return running_total * self._coupon.discount_percentage


class BOGODiscountStrategy(DiscountStrategy):
    name = "BOGODiscount"
    priority = 5   # item-level discounts run before total-level

    def __init__(self, target_category: ItemCategory):
        self._target_category = target_category

    def calculate(self, cart: Cart, running_total: float) -> float:
        # Expand line items into per-unit prices, sort ascending (cheapest free).
        unit_prices = sorted(
            price
            for item in cart.items
            if item.category == self._target_category
            for price in [item.base_price] * item.quantity
        )
        freebies = floor(len(unit_prices) / 3)
        return sum(unit_prices[:freebies])


# ─── Orchestrator ─────────────────────────────────────────────────────────────

class PricingOrchestrator:
    def __init__(self, cart: Cart, strategies: list[DiscountStrategy]):
        self._cart = cart
        self._strategies = strategies

    def apply(self) -> float:
        total = self._cart.raw_total()
        print(f"Raw Total = R${total}")

        for strategy in sorted(self._strategies, key=lambda s: s.priority):
            discount = strategy.calculate(self._cart, total)
            total -= discount
            print(f"{strategy.name} discount: R${discount}, running total: R${total}")

        return total


# ─── Composition root ─────────────────────────────────────────────────────────

def _to_epoch_ms(iso: str) -> int:
    return int(datetime.fromisoformat(iso).timestamp() * 1000)


def main() -> None:
    user = User("Vitor", is_member=True)
    cart = Cart([
        CartItem("pillow",            "XPTO-001", 3, 20,  ItemCategory.BAD_AND_BATH),
        CartItem("notebook-dell",     "XPTO-002", 2, 300, ItemCategory.ELECTRONICS),
        CartItem("notebook-dell-max", "XPTO-003", 1, 400, ItemCategory.ELECTRONICS),
        CartItem("notebook-dell-pro", "XPTO-004", 2, 500, ItemCategory.ELECTRONICS),
    ])

    expired_coupon = Coupon("coupon-xpto", _to_epoch_ms("2024-05-02T16:00:00"), 0.5)
    valid_coupon = Coupon("coupon-yuio", _to_epoch_ms("2027-05-02T16:00:00"), 0.5)

    orchestrator = PricingOrchestrator(cart, [
        PercentageDiscountStrategy(),
        ValentineDaysDiscountStrategy(),
        IsMemberDiscountStrategy(user),
        CouponDiscountStrategy(expired_coupon),
        CouponDiscountStrategy(valid_coupon),
        BOGODiscountStrategy(ItemCategory.ELECTRONICS),
    ])

    total = orchestrator.apply()
    print(total)


if __name__ == "__main__":
    main()
