import { describe, expect, test } from "bun:test";
import { currentTab, navigationTabs, tabBadge } from "../lib/navigation";

function labelsAndPaths(kind: Parameters<typeof navigationTabs>[0]) {
	return navigationTabs(kind).map((tab) => [tab.label, tab.href]);
}

describe("navigationTabs", () => {
	test("a student gets Home, Events, Schedule and Me", () => {
		expect(labelsAndPaths("student")).toEqual([
			["Home", "/student"],
			["Events", "/student/events"],
			["Schedule", "/student/schedule"],
			["Me", "/student/settings"],
		]);
	});

	test("an event manager keeps the student tabs and gains Manage before Me", () => {
		expect(labelsAndPaths("eventManager")).toEqual([
			["Home", "/student"],
			["Events", "/student/events"],
			["Schedule", "/student/schedule"],
			["Manage", "/admin"],
			["Me", "/student/settings"],
		]);
	});

	test("an admin gets Today, Events, Schedule and People", () => {
		expect(labelsAndPaths("admin")).toEqual([
			["Today", "/admin"],
			["Events", "/admin/events"],
			["Schedule", "/admin/schedule"],
			["People", "/admin/people"],
		]);
	});

	test("a visitor without access has no tabs", () => {
		expect(navigationTabs("loading")).toEqual([]);
		expect(navigationTabs("signedOut")).toEqual([]);
		expect(navigationTabs("revoked")).toEqual([]);
	});

	test("every tab in a set has its own key", () => {
		for (const kind of ["student", "eventManager", "admin"] as const) {
			const keys = navigationTabs(kind).map((tab) => tab.key);

			expect(new Set(keys).size).toBe(keys.length);
		}
	});
});

describe("currentTab", () => {
	test("each student page marks its own tab as current", () => {
		expect(currentTab("student", "/student")?.label).toBe("Home");
		expect(currentTab("student", "/student/events")?.label).toBe("Events");
		expect(currentTab("student", "/student/schedule")?.label).toBe("Schedule");
		expect(currentTab("student", "/student/settings")?.label).toBe("Me");
	});

	test("a trailing slash does not change the current tab", () => {
		expect(currentTab("student", "/student/events/")?.label).toBe("Events");
	});

	test("an event manager's event page counts as Manage, not Home", () => {
		expect(currentTab("eventManager", "/admin")?.label).toBe("Manage");
		expect(currentTab("eventManager", "/admin/event/abc123")?.label).toBe(
			"Manage",
		);
	});

	test("an admin's schedule page is Schedule, not Today", () => {
		expect(currentTab("admin", "/admin/schedule")?.label).toBe("Schedule");
		expect(currentTab("admin", "/admin")?.label).toBe("Today");
	});

	test("an admin's event page counts as Events and Settings is no tab at all", () => {
		expect(currentTab("admin", "/admin/event/abc123")?.label).toBe("Events");
		expect(currentTab("admin", "/admin/events")?.label).toBe("Events");
		expect(currentTab("admin", "/admin/people")?.label).toBe("People");
		expect(currentTab("admin", "/admin/settings")).toBeNull();
	});

	test("a page outside the tab set has no current tab", () => {
		expect(currentTab("student", "/unauthorized")).toBeNull();
		expect(currentTab("signedOut", "/student")).toBeNull();
	});
});

function tabWithLabel(kind: Parameters<typeof navigationTabs>[0], label: string) {
	const tab = navigationTabs(kind).find((candidate) => candidate.label === label);

	if (!tab) throw new Error(`${kind} has no ${label} tab`);

	return tab;
}

describe("tabBadge", () => {
	test("an admin's Today tab shows the pending signup count", () => {
		expect(tabBadge(tabWithLabel("admin", "Today"), 3)).toEqual({
			count: 3,
			label: "3 pending signups",
		});
	});

	test("an event manager's Manage tab shows the pending signup count", () => {
		expect(tabBadge(tabWithLabel("eventManager", "Manage"), 1)).toEqual({
			count: 1,
			label: "1 pending signup",
		});
	});

	test("no badge appears when nothing is pending", () => {
		expect(tabBadge(tabWithLabel("admin", "Today"), 0)).toBeNull();
		expect(tabBadge(tabWithLabel("eventManager", "Manage"), 0)).toBeNull();
	});

	test("no other tab carries a badge", () => {
		for (const kind of ["student", "eventManager", "admin"] as const) {
			for (const tab of navigationTabs(kind)) {
				if (tab.label !== "Today" && tab.label !== "Manage") {
					expect([tab.label, tabBadge(tab, 5)]).toEqual([tab.label, null]);
				}
			}
		}
	});
});
