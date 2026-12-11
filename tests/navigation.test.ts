import { describe, expect, test } from "bun:test";
import { currentTab, navigationTabs } from "../lib/navigation";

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

	test("a page outside the tab set has no current tab", () => {
		expect(currentTab("student", "/unauthorized")).toBeNull();
		expect(currentTab("signedOut", "/student")).toBeNull();
	});
});
