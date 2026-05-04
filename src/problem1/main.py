"""
Problem 1 — Notification Dispatcher (warm-up: D + O)

Domain: A User should receive notifications when something happens (e.g., "your order shipped").
Each user has preferences: some want email, some SMS, some push, some all of them.

Rules:
    - Each channel formats the message differently (Email has subject + body; SMS truncates to
      160 chars; Push has title + payload).
    - A user can subscribe to multiple channels.
    - The OrderService (caller) must NOT know which channels exist.

SOLID constraints:
    - D — OrderService depends only on a Notifier abstraction, never on EmailSender, SMSSender, etc.
    - O — Adding a new channel (e.g., Slack) must require zero changes to OrderService or User.
    - S — Formatting the message ≠ delivering it. Separate them.

Trap to avoid: don't put `if channel == 'email'` anywhere outside the wiring/composition root.

---

- S — Single Responsibility Principle: a class should have one reason to change.
- O — Open/Closed Principle: open for extension, closed for modification.
- L — Liskov Substitution Principle: subtypes must be usable in place of their parent type.
- I — Interface Segregation Principle: clients shouldn't depend on methods they don't use.
- D — Dependency Inversion Principle: depend on abstractions, not on concrete implementations.
"""

from __future__ import annotations

import json
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from typing import Optional


class OrderStatus(Enum):
    RECEIVED = "RECEIVED"
    SHIPPED = "SHIPPED"
    CONCLUDED = "CONCLUDED"
    FAILED = "FAILED"


class ChannelType(Enum):
    EMAIL = "EMAIL"
    SMS = "SMS"
    PUSH = "PUSH"
    SLACK = "SLACK"


@dataclass
class User:
    name: str
    email: str
    phone_number: str
    device_token: str
    preferences: list[ChannelType]
    slack_channel_id: Optional[str] = None


@dataclass
class Message:
    title: str
    body: str
    data: dict = field(default_factory=dict)


# ─── Notifier abstraction ─────────────────────────────────────────────────────

class Notifier(ABC):
    channel_type: ChannelType

    @abstractmethod
    def notify_user(self, user: User, message: Message) -> None: ...


class EmailNotifier(Notifier):
    channel_type = ChannelType.EMAIL

    def notify_user(self, user: User, message: Message) -> None:
        print(
            f"\n            <email={user.email}>"
            f"\n                <Title>: {{{message.title}}}"
            f"\n                <Body>: {{{message.body}}}"
            f"\n            </email>\n"
        )


class SMSNotifier(Notifier):
    channel_type = ChannelType.SMS

    def notify_user(self, user: User, message: Message) -> None:
        text = f"{message.title}: {message.body}"[:160]
        print(f"<sms={user.phone_number}> {text}")


class PushNotifier(Notifier):
    channel_type = ChannelType.PUSH

    def notify_user(self, user: User, message: Message) -> None:
        print(f"<push token={user.device_token}> {message.title} | data={json.dumps(message.data)}")


# ─── Slack: layered DIP — notifier depends on a SlackClient abstraction ───────

class SlackClient(ABC):
    @abstractmethod
    def send_message(self, channel_id: str, text: str) -> None: ...


class MockSlackClient(SlackClient):
    def send_message(self, channel_id: str, text: str) -> None:
        print(f"\n            ChannelID: {channel_id},"
              f"\n            Message: {text}\n")


class SlackNotifier(Notifier):
    channel_type = ChannelType.SLACK

    def __init__(self, slack_client: SlackClient):
        self._slack_client = slack_client

    def notify_user(self, user: User, message: Message) -> None:
        if user.slack_channel_id:
            self._slack_client.send_message(user.slack_channel_id, f"{message.title}: {message.body}")
            return
        print("there is no slack_channel_id defined in user configuration...")


# ─── Dispatcher ───────────────────────────────────────────────────────────────

class NotificationDispatcher:
    def __init__(self, notifiers: list[Notifier]):
        self._notifiers: dict[ChannelType, Notifier] = {n.channel_type: n for n in notifiers}

    def send(self, user: User, message: Message) -> None:
        for pref in user.preferences:
            notifier = self._notifiers.get(pref)
            if notifier is not None:
                notifier.notify_user(user, message)


# ─── Domain ───────────────────────────────────────────────────────────────────

@dataclass
class Order:
    id: str
    status: OrderStatus = OrderStatus.RECEIVED


class OrderService:
    def __init__(self, dispatcher: NotificationDispatcher):
        self._dispatcher = dispatcher

    def receive(self, order: Order, user: User) -> None:
        order.status = OrderStatus.RECEIVED
        self._dispatcher.send(user, Message(
            "We received your order!",
            f"Order {order.id} was registered, and is being prepared for shipping",
        ))

    def ship(self, order: Order, user: User) -> None:
        order.status = OrderStatus.SHIPPED
        self._dispatcher.send(user, Message(
            "Your order has been shipped!",
            f"Order {order.id} was shipped",
        ))

    def conclude(self, order: Order, user: User) -> None:
        order.status = OrderStatus.CONCLUDED
        self._dispatcher.send(user, Message(
            "Order concluded!",
            f"Order {order.id} was concluded",
        ))

    def fails(self, order: Order, user: User) -> None:
        order.status = OrderStatus.FAILED
        self._dispatcher.send(user, Message(
            "Sorry, something went wrong...",
            f"Order {order.id} failed",
        ))


# ─── Composition root ─────────────────────────────────────────────────────────

def main() -> None:
    user_orders = [
        (User("Vitor", "vitor@email.com", "9999999999", "xpto",
              [ChannelType.EMAIL, ChannelType.SMS]),
         Order("order-a")),
        (User("João", "joao@email.com", "88888888888", "xpto",
              [ChannelType.EMAIL, ChannelType.SMS, ChannelType.PUSH]),
         Order("order-b")),
        (User("Maria", "maria@email.com", "777777777", "xpto",
              [ChannelType.SLACK], slack_channel_id="1234567"),
         Order("order-c")),
    ]

    dispatcher = NotificationDispatcher([
        EmailNotifier(),
        SMSNotifier(),
        PushNotifier(),
        SlackNotifier(MockSlackClient()),
    ])
    order_service = OrderService(dispatcher)

    for user, order in user_orders:
        order_service.receive(order, user)
    for user, order in user_orders:
        order_service.ship(order, user)
    for user, order in user_orders:
        order_service.conclude(order, user)


if __name__ == "__main__":
    main()
