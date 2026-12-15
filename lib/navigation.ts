import type { AccessKind } from "@/lib/access";

export type NavigationTab = {
	key: "home" | "events" | "schedule" | "manage" | "me" | "today" | "people";
	label: string;
	href: string;
	prefixes?: readonly string[];
	showsPendingCount?: true;
};

export type TabBadge = { count: number; label: string };

const STUDENT_TABS = {
	home: { key: "home", label: "Home", href: "/student" },
	events: { key: "events", label: "Events", href: "/student/events" },
	schedule: { key: "schedule", label: "Schedule", href: "/student/schedule" },
	me: { key: "me", label: "Me", href: "/student/settings" },
} as const satisfies Record<string, NavigationTab>;

const MANAGE_TAB: NavigationTab = {
	key: "manage",
	label: "Manage",
	href: "/admin",
	prefixes: ["/admin/event"],
	showsPendingCount: true,
};

const ADMIN_TABS: readonly NavigationTab[] = [
	{
		key: "today",
		label: "Today",
		href: "/admin",
		prefixes: [],
		showsPendingCount: true,
	},
	{
		key: "events",
		label: "Events",
		href: "/admin/events",
		prefixes: ["/admin/events", "/admin/event"],
	},
	{ key: "schedule", label: "Schedule", href: "/admin/schedule" },
	{ key: "people", label: "People", href: "/admin/people" },
];

export function navigationTabs(kind: AccessKind): readonly NavigationTab[] {
	if (kind === "student") return Object.values(STUDENT_TABS);

	if (kind === "eventManager") {
		return [
			STUDENT_TABS.home,
			STUDENT_TABS.events,
			STUDENT_TABS.schedule,
			MANAGE_TAB,
			STUDENT_TABS.me,
		];
	}

	if (kind === "admin") return ADMIN_TABS;

	return [];
}

export function currentTab(
	kind: AccessKind,
	pathname: string,
): NavigationTab | null {
	const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

	const matching = navigationTabs(kind).filter(
		(tab) =>
			path === tab.href ||
			(tab.prefixes ?? [tab.href]).some((prefix) =>
				path.startsWith(`${prefix}/`),
			),
	);

	return (
		matching.toSorted((a, b) => b.href.length - a.href.length).at(0) ?? null
	);
}

export function tabBadge(tab: NavigationTab, pendingCount: number): TabBadge | null {
	if (!tab.showsPendingCount || pendingCount === 0) return null;

	return {
		count: pendingCount,
		label: `${pendingCount} pending ${pendingCount === 1 ? "signup" : "signups"}`,
	};
}
