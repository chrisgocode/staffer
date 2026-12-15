import { expect, test } from "bun:test";
import { inboxBadge, isAppRoute, receivedAt } from "../lib/inbox";

test("the bell shows no badge when everything is read and caps the count at 99", () => {
	expect(inboxBadge(0)).toBeNull();
	expect(inboxBadge(1)).toEqual({ text: "1", label: "Notifications, 1 unread" });
	expect(inboxBadge(100)).toEqual({ text: "99+", label: "Notifications, more than 99 unread" });
});

test("notification times read like a phone's: minutes, hours, yesterday, then a date in New York", () => {
	const now = Date.parse("2026-03-10T15:00:00Z");

	expect(receivedAt(now - 20_000, now)).toBe("Just now");
	expect(receivedAt(now - 5 * 60_000, now)).toBe("5 min ago");
	expect(receivedAt(now - 3 * 3_600_000, now)).toBe("3 h ago");
	expect(receivedAt(Date.parse("2026-03-09T20:00:00Z"), now)).toBe("Yesterday");
	expect(receivedAt(Date.parse("2026-03-03T01:00:00Z"), now)).toBe("Mar 2");
});

test("a notification only opens pages inside the app", () => {
	expect(isAppRoute("/student/events?event=abc")).toBe(true);
	expect(isAppRoute("//evil.example/phish")).toBe(false);
	expect(isAppRoute("https://evil.example")).toBe(false);
});
