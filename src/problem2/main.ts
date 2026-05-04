/*
Problem 2 — Discount Engine for a Shopping Cart (Strategy Pattern + O + I)

Domain: A Cart has CartItem[]. Apply discounts before checkout. Discounts come in flavors:
    - Percentage off the total (e.g., 10%)
    - Fixed amount off (e.g., U$20)
    - "Buy 2, get 1 free" on a specific category
    - Member-only discount (only if user.isMember === true)
    - Coupon-based (requires a valid code)

Multiple discounts can stack, but order matters (percentage applies before fixed, by business rule).

SOLID constraints:
    - O — Each discount is its own class. Adding "free shipping over U$200" should require no edits to existing discounts or to Cart.
    - I — Not every discount needs a coupon code or a user. Don't put couponCode and user on a fat base interface that everyone implements with null.
    Segregate.
    - S — Cart calculates totals. It does NOT decide which discounts apply. A separate orchestrator does.
    - L — Any Discount must be substitutable: calling .apply(cart) returns a new total without surprising side effects.

Trap to avoid: a single Discount class with a type field and a giant switch — that's the anti-pattern this exercise targets.

---

- S — Single Responsibility Principle: a class should have one reason to change (one responsibility, one actor it answers to).                              
- O — Open/Closed Principle: open for extension, closed for modification (add new behavior via new code, not by editing existing code).
- L — Liskov Substitution Principle: subtypes must be usable anywhere their parent type is, without breaking expectations.                                  
- I — Interface Segregation Principle: clients shouldn't be forced to depend on methods they don't use (prefer many small interfaces over one fat one).     
- D — Dependency Inversion Principle: depend on abstractions, not on concrete implementations (high-level modules don't import low-level details). 

*/

class User {
    constructor(
        public name: string,
        public isMember: boolean,
    ) { }
}

class Coupon {
    constructor(
        public id: string,
        public expirationDate: number,
        public discountPercentage: number,
    ) {}
}

enum ItemCategory {
    badAndbath = 'BAD_AND_BATH',
    food = 'FOOD',
    electronics = 'ELECTRONICS'
}

class CartItem {
    constructor(
        public name: string,
        public sku: string,
        public quantity: number,
        public basePrice: number,
        public category: ItemCategory,
    ) { }
}

class Cart {
    items: CartItem[];
    total: number = 0;

    constructor(items: CartItem[] = []) {
        this.items = items;
    };

    rawTotal() {
        let total = 0;
        this.items.forEach((item: CartItem) => {
            total += item.basePrice * item.quantity;
        })
        return total;
    }
};

interface DiscountStrategy {
    name: string;
    priority: number;

    calculate(cart: Cart, rawTotal: number): number;
};

class PercentageDiscountStrategy implements DiscountStrategy {
    name: string = 'PercentageDiscount'
    priority: number = 10;

    calculate(_: Cart, rawTotal: number): number {
        return rawTotal * 0.1;
    }
}

class ValentineDaysDiscountStrategy implements DiscountStrategy {
    priority: number = 100;
    name: string = 'ValentineDaysDiscount'

    calculate(_: Cart, rawTotal: number): number {
        return (rawTotal - 10) <= 0 ? 0 : 10;;
    }
}

class IsMemberDiscountStrategy implements DiscountStrategy {
    priority: number = 20;

    name: string = 'IsMemberDiscount'

    private user: User;

    constructor(user: User) {
        this.user = user;
    }

    calculate(_: Cart, rawTotal: number): number {
        return this.user.isMember ? rawTotal * 0.1 : 0;
    }
}

class CouponDiscountStrategy implements DiscountStrategy {
    priority: number = 30;
    name: string = 'CouponDiscount'

    private coupon: Coupon;

    constructor(coupon: Coupon) {
        this.coupon = coupon;
    }

    calculate(_: Cart, rawTotal: number): number {
        const now = new Date();
        
        if (this.coupon.expirationDate < now.getTime()) {
            return 0;
        }

        return rawTotal * this.coupon.discountPercentage;
    }
}

class BOGODiscountStrategy implements DiscountStrategy {
    priority: number = 5;
    name: string = 'BOGODiscount'

    constructor(private targetCategory: ItemCategory) {}

    calculate(cart: Cart, _: number): number {
        const targetItems = cart.items.filter(item => item.category === this.targetCategory);

        if (targetItems.length === 0) { 
            return 0;
        }

        const unitPrices = cart.items
            .filter(i => i.category === this.targetCategory)
            .flatMap(i => Array(i.quantity).fill(i.basePrice))
            .sort((a, b) => a - b)

        let discount = 0;
        const freebies = Math.floor((unitPrices.length) / 3);
        return unitPrices.slice(0, freebies).reduce((sum, p) => sum + p, 0);
    }
}


class PricingOrchestrator {
    private readonly cart: Cart;
    private discountStrategies: DiscountStrategy[];

    constructor(
        cart: Cart,
        discountStrategies: DiscountStrategy[]
    ) {
        this.cart = cart;
        this.discountStrategies = discountStrategies;
    }

    apply(): number {
        let total = this.cart.rawTotal();

        console.log(`Raw Total = R$${total}`);
        [...this.discountStrategies]
            .sort((a, b) => a.priority - b.priority)
            .forEach(d => { 
                const discount = d.calculate(this.cart, total);
                total -= discount; 
                console.log(`${d.name} discount: R$${discount}, running total: R$${total}`);
            });

        return total;
    }

};

function main() {

    const user = new User('Vitor', true);
    const cart = new Cart([
        new CartItem('pillow', 'XPTO-001', 3, 20, ItemCategory.badAndbath),
        new CartItem('notebook-dell', 'XPTO-002', 2, 300, ItemCategory.electronics),
        new CartItem('notebook-dell-max', 'XPTO-003', 1, 400, ItemCategory.electronics),
        new CartItem('notebook-dell-pro', 'XPTO-004', 2, 500, ItemCategory.electronics),
    ])

    const expiredCoupon = new Coupon(
        'coupon-xpto', 
        new Date("2024-05-02T16:00:00").getTime(), 
        0.5,
    )
    const validCoupon = new Coupon(
        'coupon-yuio', 
        new Date("2027-05-02T16:00:00").getTime(), 
        0.5,
    )

    const orchestrator = new PricingOrchestrator(
        cart,
        [
            new PercentageDiscountStrategy(),
            new ValentineDaysDiscountStrategy(),
            new IsMemberDiscountStrategy(user),
            new CouponDiscountStrategy(expiredCoupon),
            new CouponDiscountStrategy(validCoupon),
            new BOGODiscountStrategy(ItemCategory.electronics),
        ]
    )

    const total: number = orchestrator.apply();
    console.log(total)

    // checkout impl...
};

main();
