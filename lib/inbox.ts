import type { Route } from "next";
import { dateInNewYork } from "./read-only-schedule";

const MINUTE = 60_000;

const HOUR = 60 * MINUTE;

const DAY = 24 * HOUR;

export function inboxBadge(unread: number) {
	if (unread === 0) return null;

	if (unread > 99) return { text: "99+", label: "Notifications, more than 99 unread" };

	return { text: String(unread), label: `Notifications, ${unread} unread` };
}

export function receivedAt(createdAt: number, now: number) {
	const elapsed = now - createdAt;
	const day = dateInNewYork(new Date(createdAt));

	if (elapsed < MINUTE) return "Just now";

	if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;

	if (day === dateInNewYork(new Date(now))) return `${Math.floor(elapsed / HOUR)} h ago`;

	if (day === dateInNewYork(new Date(now - DAY))) return "Yesterday";

	return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function isAppRoute(url: string): url is Route {
	return url.startsWith("/") && !url.startsWith("//");
}
