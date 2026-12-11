import type { AccessKind } from "@/lib/access";

export type NavigationTab = {
	key: "home" | "events" | "schedule" | "manage" | "me" | "today" | "people";
	label: string;
	href: string;
};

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
};

const ADMIN_TABS: readonly NavigationTab[] = [
	{ key: "today", label: "Today", href: "/admin" },
	{ key: "events", label: "Events", href: "/admin/events" },
	{ key: "schedule", label: "Schedule", href: "/admin/schedule" },
	{ key: "people", label: "People", href: "/admin/people" },
];

export function navigationTabs(kind: AccessKind): readonly NavigationTab[] {
	switch (kind) {
		case "student":
			return Object.values(STUDENT_TABS);
		case "eventManager":
			return [
				STUDENT_TABS.home,
				STUDENT_TABS.events,
				STUDENT_TABS.schedule,
				MANAGE_TAB,
				STUDENT_TABS.me,
			];
		case "admin":
			return ADMIN_TABS;
		case "loading":
		case "signedOut":
		case "revoked":
			return [];
	}
}

export function currentTab(
	kind: AccessKind,
	pathname: string,
): NavigationTab | null {
	const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

	const matching = navigationTabs(kind).filter(
		(tab) => path === tab.href || path.startsWith(`${tab.href}/`),
	);

	return (
		matching.toSorted((a, b) => b.href.length - a.href.length).at(0) ?? null
	);
}
