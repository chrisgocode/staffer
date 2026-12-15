# The inbox is the record; push is a nudge

Every notification is first written to the person's inbox, in the same mutation as the change that caused it. Push notifications (#132), when they arrive, only point at an inbox item.

- **One kind per change, from one place.** A helper in `convex/inbox.ts` writes the notification. Every mutation that makes the change calls it. Approving a signup has two paths (bulk and single), and the prototype missed one of them.
- **No duplicates while unread.** A notification has a kind and a subject, such as a signup, an event, a semester or a user. If the same kind and subject is still unread for that person, it is updated in place instead of added again.
- **Retract what stopped being true.** Undoing an approval removes "Signup approved". Cancelling an event removes "Event changed" for it.
- **Text is written when the change happens.** The inbox shows what was true at that moment. A link can go stale, such as an event deleted later, so the page it opens has to handle a missing target.

## Why

- **iOS replaces notifications unreliably.** Notifications that share a tag stack instead of replacing each other (WebKit bug 258922). Pushes can also be lost, revoked or rate-limited. Read state and deduplication can't live on the device.
- **Push is opt-in.** Many students will never turn it on, so the inbox must work on its own.
- **Atomic with the change.** Writing the notification in the same mutation means a change can never happen without its notification, and vice versa.

See `docs/research/pwa-push-notifications.md`.
