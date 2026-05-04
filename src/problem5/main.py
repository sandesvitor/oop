"""
Problem 5 — Payment Gateway Adapters (Adapter Pattern + D + O)

Domain: Accept payments via three providers, each with a completely different API shape:

    Stripe SDK expects:
        amount: int (cents),  currency: 'usd'/'eur'/...,  source: token (str)
        returns: { id, status: 'succeeded'/'failed', livemode }

    PayPal SDK expects:
        total: '99.99' (string-decimal),  currency_code: 'USD',  payer_id: str
        returns: { transactionId, state: 'approved'/'denied' }

    Pix SDK expects:
        valor: float (BRL reais),  chave: str (PIX key),  descricao: str
        returns: { idTransacao, sucesso }

The OrderService should call ONE method:
    payment_service.charge(order, payment_method) → ChargeResult

SOLID constraints:
    - Adapter — Each adapter wraps one foreign SDK and translates between its shape and the
      domain contract.
    - D — OrderService depends on PaymentGateway, never on Stripe/PayPal/Pix directly. Layered
      DIP: each adapter depends on its SDK abstraction.
    - O — New providers = new adapter class only.
    - L — Every adapter must satisfy the same charge() contract.
    - I — A separate `Refundable` interface lets only providers that support refunds expose
      that capability. Pix doesn't implement Refundable — calling refund on it is impossible
      at design time, not just runtime.

Trap to avoid: passing raw SDKs into business logic and branching on which one. The whole
point of an adapter is to translate ONCE, at the boundary.

---

- S — Single Responsibility Principle.
- O — Open/Closed Principle.
- L — Liskov Substitution Principle.
- I — Interface Segregation Principle.
- D — Dependency Inversion Principle.
"""

from __future__ import annotations

import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum
from typing import Optional, Union


class PaymentProvider(Enum):
    STRIPE = "STRIPE"
    PAYPAL = "PAYPAL"
    PIX = "PIX"
    APPLE_PAY = "APPLE_PAY"


# Per-call payment data — discriminated on `provider`. Each variant carries the
# fields its provider needs.
@dataclass
class StripePaymentMethod:
    token: str
    provider: PaymentProvider = PaymentProvider.STRIPE


@dataclass
class PayPalPaymentMethod:
    payer_id: str
    provider: PaymentProvider = PaymentProvider.PAYPAL


@dataclass
class PixPaymentMethod:
    pix_key: str
    description: str
    provider: PaymentProvider = PaymentProvider.PIX


@dataclass
class ApplePayPaymentMethod:
    currency_iso: str
    device_account_number: str
    merchant_id: str
    provider: PaymentProvider = PaymentProvider.APPLE_PAY


PaymentMethod = Union[
    StripePaymentMethod,
    PayPalPaymentMethod,
    PixPaymentMethod,
    ApplePayPaymentMethod,
]


@dataclass
class ChargeResult:
    transaction_id: str
    success: bool
    provider: PaymentProvider


@dataclass
class RefundResult:
    refund_id: str
    success: bool
    provider: PaymentProvider
    amount_refunded: Optional[float] = None


# ─── Domain interfaces ────────────────────────────────────────────────────────

class PaymentGateway(ABC):
    provider: PaymentProvider

    @abstractmethod
    def charge(self, amount: float, currency: str, payment_method: PaymentMethod) -> ChargeResult: ...


class Refundable(ABC):
    @abstractmethod
    def refund(self, transaction_id: str, amount: Optional[float] = None) -> RefundResult: ...


# ─── SDK abstractions (so adapters can mock for tests) ────────────────────────

class StripeSDK(ABC):
    @abstractmethod
    def charge(self, amount: int, currency: str, source: str) -> dict: ...
    @abstractmethod
    def refund(self, charge: str, amount: Optional[int] = None,
               reason: Optional[str] = None) -> dict: ...


class PayPalSDK(ABC):
    @abstractmethod
    def charge(self, total: str, currency_code: str, payer_id: str) -> dict: ...
    @abstractmethod
    def refund(self, capture_id: str, amount: Optional[dict] = None,
               note_to_payer: Optional[str] = None) -> dict: ...


class PixSDK(ABC):
    @abstractmethod
    def charge(self, valor: float, chave: str, descricao: str) -> dict: ...


class ApplePaySDK(ABC):
    @abstractmethod
    def pay(self, payload: dict) -> dict: ...


# ─── Mock SDKs ────────────────────────────────────────────────────────────────

class MockStripeSDK(StripeSDK):
    def charge(self, amount: int, currency: str, source: str) -> dict:
        print(f"[Mock Stripe] received: amount={amount} currency={currency} source={source}")
        return {"id": str(uuid.uuid4()), "status": "succeeded", "livemode": False}

    def refund(self, charge: str, amount: Optional[int] = None,
               reason: Optional[str] = None) -> dict:
        print(f"[Mock Stripe] REFUND: charge={charge} amount={amount} reason={reason}")
        return {"id": str(uuid.uuid4()), "status": "succeeded", "amountRefunded": amount or 0}


class MockPayPalSDK(PayPalSDK):
    def charge(self, total: str, currency_code: str, payer_id: str) -> dict:
        print(f"[Mock PayPal] received: total='{total}' currency_code={currency_code} payer_id={payer_id}")
        return {"transactionId": str(uuid.uuid4()), "state": "approved"}

    def refund(self, capture_id: str, amount: Optional[dict] = None,
               note_to_payer: Optional[str] = None) -> dict:
        amount_value = amount["value"] if amount else None
        print(f"[Mock PayPal] REFUND: capture_id={capture_id} amount={amount_value} note_to_payer={note_to_payer}")
        return {
            "id": str(uuid.uuid4()),
            "status": "COMPLETED",
            "amount": amount or {"value": "0.00", "currency_code": "USD"},
        }


class MockPixSDK(PixSDK):
    def charge(self, valor: float, chave: str, descricao: str) -> dict:
        print(f"[Mock Pix] recebeu: valor={valor} chave={chave} descricao='{descricao}'")
        return {"idTransacao": str(uuid.uuid4()), "sucesso": True}


class MockApplePaySDK(ApplePaySDK):
    def pay(self, payload: dict) -> dict:
        print(f"[Mock Apple Pay] recebeu: amountMinor={payload['amountMinor']} "
              f"currencyISO={payload['currencyISO']} "
              f"deviceAccountNumber={payload['deviceAccountNumber']} "
              f"merchantId={payload['merchantId']}")
        return {"paymentToken": str(uuid.uuid4()), "ok": 0}


# ─── Adapters (each translates between domain and one SDK) ────────────────────

class StripeAdapter(PaymentGateway, Refundable):
    provider = PaymentProvider.STRIPE

    def __init__(self, sdk: StripeSDK):
        self._sdk = sdk

    def charge(self, amount: float, currency: str, payment_method: PaymentMethod) -> ChargeResult:
        if not isinstance(payment_method, StripePaymentMethod):
            raise RuntimeError("StripeAdapter received a non-Stripe PaymentMethod")
        result = self._sdk.charge(round(amount * 100), currency.lower(), payment_method.token)
        return ChargeResult(
            transaction_id=result["id"],
            success=result["status"] == "succeeded",
            provider=PaymentProvider.STRIPE,
        )

    def refund(self, transaction_id: str, amount: Optional[float] = None) -> RefundResult:
        cents = round(amount * 100) if amount is not None else None
        result = self._sdk.refund(transaction_id, cents)
        return RefundResult(
            refund_id=result["id"],
            success=result["status"] == "succeeded",
            provider=PaymentProvider.STRIPE,
            amount_refunded=result["amountRefunded"] / 100,
        )


class PayPalAdapter(PaymentGateway, Refundable):
    provider = PaymentProvider.PAYPAL

    def __init__(self, sdk: PayPalSDK):
        self._sdk = sdk

    def charge(self, amount: float, currency: str, payment_method: PaymentMethod) -> ChargeResult:
        if not isinstance(payment_method, PayPalPaymentMethod):
            raise RuntimeError("PayPalAdapter received a non-PayPal PaymentMethod")
        result = self._sdk.charge(f"{amount:.2f}", currency.upper(), payment_method.payer_id)
        return ChargeResult(
            transaction_id=result["transactionId"],
            success=result["state"] == "approved",
            provider=PaymentProvider.PAYPAL,
        )

    def refund(self, transaction_id: str, amount: Optional[float] = None) -> RefundResult:
        amount_obj = ({"value": f"{amount:.2f}", "currency_code": "USD"}
                      if amount is not None else None)
        result = self._sdk.refund(transaction_id, amount_obj)
        return RefundResult(
            refund_id=result["id"],
            success=result["status"] == "COMPLETED",
            provider=PaymentProvider.PAYPAL,
            amount_refunded=float(result["amount"]["value"]),
        )


class PixAdapter(PaymentGateway):
    """Note: Pix does NOT implement Refundable — that's the ISP win."""
    provider = PaymentProvider.PIX

    def __init__(self, sdk: PixSDK):
        self._sdk = sdk

    def charge(self, amount: float, currency: str, payment_method: PaymentMethod) -> ChargeResult:
        if not isinstance(payment_method, PixPaymentMethod):
            raise RuntimeError("PixAdapter received a non-Pix PaymentMethod")
        result = self._sdk.charge(amount, payment_method.pix_key, payment_method.description)
        return ChargeResult(
            transaction_id=result["idTransacao"],
            success=result["sucesso"],
            provider=PaymentProvider.PIX,
        )


class ApplePayAdapter(PaymentGateway):
    provider = PaymentProvider.APPLE_PAY

    def __init__(self, sdk: ApplePaySDK):
        self._sdk = sdk

    def charge(self, amount: float, currency: str, payment_method: PaymentMethod) -> ChargeResult:
        if not isinstance(payment_method, ApplePayPaymentMethod):
            raise RuntimeError("ApplePayAdapter received a non-ApplePay PaymentMethod")
        result = self._sdk.pay({
            "amountMinor": round(amount * 100),
            "currencyISO": payment_method.currency_iso,
            "deviceAccountNumber": payment_method.device_account_number,
            "merchantId": payment_method.merchant_id,
        })
        return ChargeResult(
            transaction_id=result["paymentToken"],
            success=result["ok"] == 0,
            provider=PaymentProvider.APPLE_PAY,
        )


# ─── Domain ───────────────────────────────────────────────────────────────────

@dataclass
class Order:
    id: str
    amount: float
    currency: str
    payment_method: PaymentMethod


class OrderService:
    def __init__(self, gateways: list[PaymentGateway]):
        self._gateways = gateways

    def execute_payment(self, order: Order) -> Optional[ChargeResult]:
        gateway = next(
            (g for g in self._gateways if g.provider == order.payment_method.provider),
            None,
        )
        if gateway is None:
            print(f"Gateway [{order.payment_method.provider.value}] not defined")
            return None
        return gateway.charge(order.amount, order.currency, order.payment_method)

    def execute_refund(self, order: Order, transaction_id: str,
                       amount: Optional[float] = None) -> RefundResult:
        gateway = next(
            (g for g in self._gateways if g.provider == order.payment_method.provider),
            None,
        )
        if gateway is None:
            raise RuntimeError("no gateway")
        if not isinstance(gateway, Refundable):
            raise RuntimeError(f"{gateway.provider.value} does not support refunds")
        return gateway.refund(transaction_id, amount)


# ─── Composition root ─────────────────────────────────────────────────────────

def main() -> None:
    orders = [
        Order("order-1", 10, "USD", StripePaymentMethod(token="XPTO-STRIPE-1")),
        Order("order-2",  6, "EUR", PayPalPaymentMethod(payer_id="123345")),
        Order("order-3", 88, "BRL", PixPaymentMethod(pix_key="sandesvitor@gmail.com",
                                                     description="valeu =)")),
        Order("order-4", 88, "BRL", ApplePayPaymentMethod(currency_iso="brl",
                                                          device_account_number="213330000",
                                                          merchant_id="1234")),
    ]

    order_service = OrderService([
        StripeAdapter(MockStripeSDK()),
        PayPalAdapter(MockPayPalSDK()),
        PixAdapter(MockPixSDK()),
        ApplePayAdapter(MockApplePaySDK()),
    ])

    charges: dict[str, ChargeResult] = {}
    for order in orders:
        result = order_service.execute_payment(order)
        if result:
            charges[order.id] = result

    print("\n--- Refunds ---")
    print(f"Refunding order-1 (full):", order_service.execute_refund(orders[0], charges["order-1"].transaction_id))
    print(f"Refunding order-2 (partial $3.00):",
          order_service.execute_refund(orders[1], charges["order-2"].transaction_id, 3))

    try:
        order_service.execute_refund(orders[2], charges["order-3"].transaction_id)
    except RuntimeError as e:
        print(f"Refunding order-3: rejected as expected — \"{e}\"")


if __name__ == "__main__":
    main()
