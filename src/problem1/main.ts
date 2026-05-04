/*
Problem 1 — Notification Dispatcher (warm-up: D + O)                                                                                                    
                                                                                                                                                            
Domain: A User should receive notifications when something happens (e.g., "your order shipped"). Each user has preferences: some want email, some SMS, some 
push, some all of them.                                                                                                                                     
                                                                                                                                                            
Rules:                                                                                                                                                      
    - Each channel formats the message differently (Email has subject + body; SMS truncates to 160 chars; Push has title + payload).                            
    - A user can subscribe to multiple channels.                                                                                                                
    - The OrderService (caller) must NOT know which channels exist.                                                                                             
                                                                                                                                                            
SOLID constraints:                                                                                                                                          
    - D — OrderService depends only on a Notifier abstraction, never on EmailSender, SMSSender, etc.                                                          
    - O — Adding a new channel (e.g., Slack) must require zero changes to OrderService or User.                                                               
    - S — Formatting the message ≠ delivering it. Separate them.                                                                                              
                                                                                                                                                            
Trap to avoid: don't put if (channel === 'email') anywhere outside the wiring/composition root.  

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
        public email: string,
        public phoneNumber: string,
        public deviceToken: string,
        public preferences: ChannelType[],
        public slackChannelID?: string,
    ){}
}

enum OrderStatus {
    received = 'RECEIVED',
    shipped = 'SHIPPED',
    concluded = 'CONCLUDED',
    failed = 'FAILED'
}

enum ChannelType {
    email = 'EMAIL',
    sms = 'SMS',
    push = 'PUSH',
    slack = 'SLACK',
}


interface Notifier {
    channelType: ChannelType;
    notifyUser(user: User, message: Message): void;
}

class Message {
    constructor(
        public title: string,
        public body: string,
        public data: Record<string, any> = {},
    ) {}
}

class EmailNotifier implements Notifier {
    channelType: ChannelType = ChannelType.email;
    notifyUser(user: User, message: Message): void {
        console.log(`
            <email=${user.email}>
                <Title>: {${message.title}}
                <Body>: {${message.body}}
            </email>
        `)
    }
}

class SMSNotifier implements Notifier {
    channelType: ChannelType = ChannelType.sms;
    notifyUser(user: User, message: Message): void {
        const text = `${message.title}: ${message.body}`.slice(0, 160);
        console.log(`<sms=${user.phoneNumber}> ${text}`);
    }

}

class PushNotifier implements Notifier {
    channelType: ChannelType = ChannelType.push;
    notifyUser(user: User, message: Message): void {
        console.log(`<push token=${user.deviceToken}> ${message.title} | data=${JSON.stringify(message.data)}`);
    }
}

interface SlackClient {
    sendMessage(channelId: string, text: string): void;
}

class MockSlackClient implements SlackClient {
    sendMessage(channelId: string, text: string): void {
        console.log(`
            ChannelID: ${channelId},
            Message: ${text}
        `);
    }
}

class SlackNotifier implements Notifier {
    channelType: ChannelType = ChannelType.slack;

    constructor(
        private slackClient: SlackClient,
    ) {}

    notifyUser(user: User, message: Message): void {
        if (user.slackChannelID) {
            this.slackClient.sendMessage(user.slackChannelID, `${message.title}: ${message.body}`);
            return;
        }
        
        console.error('there is no slackChannelId defined in user configuration...');
    }
}

class NotificationDispatcher {
    private notifiers = new Map<ChannelType, Notifier>();

    constructor(notifiers: Notifier[]) {
        notifiers.forEach(n => this.notifiers.set(n.channelType, n));
    }

    send(user: User, message: Message) {
        user.preferences.forEach(pref => {
            this.notifiers.get(pref)?.notifyUser(user, message);
        })
    }
}

class Order {
    constructor(
        public id: string,
        public status: OrderStatus = OrderStatus.received,
    ) {}
}

class OrderService {
    constructor(private dispatcher: NotificationDispatcher) {}

    receive(order: Order, user: User) {
        order.status = OrderStatus.received;
        this.dispatcher.send(user, new Message(
            'We receive your order!',
            `Order ${order.id} was registered, and is beeing prepared for shipping`,
        ))
    }

    ship(order: Order, user: User) {
        order.status = OrderStatus.shipped;
        this.dispatcher.send(user, new Message(
            'Your order has been shipped!',
            `Order ${order.id} was shipped`,
        ))
    }

    conclude(order: Order, user: User) {
        order.status = OrderStatus.concluded;
        this.dispatcher.send(user, new Message(
            'Order concluded!',
            `Order ${order.id} was concluded`,
        ))
    }

    fails(order: Order, user: User) {
        order.status = OrderStatus.failed;
        this.dispatcher.send(user, new Message(
            'Sorry, something went wrong...',
            `Order ${order.id} failed`,
        ))
    }
}

function main() {
    const userList = [
        {
            user: new User('Vitor', 'vitor@email.com', '9999999999', 'xpto', [ChannelType.email,  ChannelType.sms]),
            order: new Order('order-a'),
        },
        {
            user: new User('João', 'joao@email.com', '88888888888', 'xpto', [ChannelType.email, ChannelType.sms, ChannelType.push]),
            order: new Order('order-b'),
        },
        {
            user: new User('Maria', 'maria@email.com', '777777777', 'xpto', [ChannelType.slack], '1234567'),
            order: new Order('order-b'),
        },
    ] 

    const notificationDispatcher = new NotificationDispatcher([
        new EmailNotifier(),
        new SMSNotifier(),
        new PushNotifier(),
        new SlackNotifier(new MockSlackClient()),
    ]);
    const orderService = new OrderService(notificationDispatcher);

    userList.forEach(user => {
        orderService.receive(user.order, user.user);
    })
    userList.forEach(user => {
        orderService.ship(user.order, user.user);
    })
    userList.forEach(user => {
        orderService.conclude(user.order, user.user);
    })
}

main()

