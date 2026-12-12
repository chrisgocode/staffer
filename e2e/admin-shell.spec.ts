import { randomUUID } from "node:crypto";
import { seedEvent } from "./convex";
import { signUpForEvent } from "./flows";
import { expect, expectMobileBasics, test } from "./fixtures";

const ADMIN_TABS = [
	{ name: "Today", path: "/admin" },
	{ name: "Events", path: "/admin/events" },
	{ name: "Schedule", path: "/admin/schedule" },
	{ name: "People", path: "/admin/people" },
];

const EVENT_MANAGER_TABS = [
	{ name: "Home", path: "/student" },
	{ name: "Events", path: "/student/events" },
	{ name: "Schedule", path: "/student/schedule" },
	{ name: "Manage", path: "/admin" },
	{ name: "Me", path: "/student/settings" },
];

for (const { name, path } of ADMIN_TABS) {
	test(`an admin reaches the ${name} tab from the main navigation and it is marked as current`, async ({
		signIn,
	}) => {
		const { page } = await signIn("admin");
		const navigation = page.getByRole("navigation", { name: "Main" });
		const tab = navigation.getByRole("link", { name, exact: true });

		await tab.click();

		await expect(page).toHaveURL(path);
		await expect(tab).toHaveAttribute("aria-current", "page");
		await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
		await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);

		if (test.info().project.name === "phone") await expectMobileBasics(page);
	});
}

for (const { name, path } of EVENT_MANAGER_TABS) {
	test(`an event manager reaches the ${name} tab from the main navigation and it is marked as current`, async ({
		signIn,
	}) => {
		const { page } = await signIn("eventManager");
		const navigation = page.getByRole("navigation", { name: "Main" });
		const tab = navigation.getByRole("link", { name, exact: true });

		await tab.click();

		await expect(page).toHaveURL(path);
		await expect(tab).toHaveAttribute("aria-current", "page");
		await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);

		if (test.info().project.name === "phone") await expectMobileBasics(page);
	});
}

test.describe("shared pending signup count", () => {
	test.describe.configure({ mode: "default" });

	test("the Today tab describes the pending signup count", async ({
		signIn,
	}) => {
		const admin = await signIn("admin");
		const title = `Open House ${randomUUID().slice(0, 8)}`;

		await seedEvent(admin.email, { title });

		const today = admin.page
			.getByRole("navigation", { name: "Main" })
			.getByRole("link", { name: "Today", exact: true });

		await expect(today).toBeVisible();
		await expect(today).toHaveAccessibleDescription("");

		const student = await signIn("student");

		await signUpForEvent(student.page, title);

		await expect(today).toHaveAccessibleDescription("1 pending signup");
	});

	test("an event manager's Manage tab describes the pending signup count", async ({
		signIn,
	}) => {
		const manager = await signIn("eventManager");
		const title = `Open House ${randomUUID().slice(0, 8)}`;

		await seedEvent(manager.email, { title });

		const student = await signIn("student");

		await signUpForEvent(student.page, title);

		await expect(
			manager.page
				.getByRole("navigation", { name: "Main" })
				.getByRole("link", { name: "Manage", exact: true }),
		).toHaveAccessibleDescription("1 pending signup");
	});
});

test("an admin's avatar menu leads to Settings", async ({ signIn }) => {
	const { page } = await signIn("admin");

	await page.getByRole("button", { name: "Account menu" }).click();
	await page.getByRole("menuitem", { name: "Settings" }).click();

	await expect(page).toHaveURL("/admin/settings");
	await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
});

test("an event manager's avatar menu has no Settings", async ({ signIn }) => {
	const { page } = await signIn("eventManager");

	await page.getByRole("button", { name: "Account menu" }).click();

	await expect(page.getByRole("menuitem", { name: "Sign Out" })).toBeVisible();
	await expect(page.getByRole("menuitem", { name: "Settings" })).toHaveCount(0);
});

for (const path of ["/admin/schedule", "/admin/people", "/admin/settings"]) {
	test(`an event manager visiting ${path} is sent to the student home`, async ({
		signIn,
	}) => {
		const { page } = await signIn("eventManager");

		await page.goto(path);

		await expect(page).toHaveURL("/student");
	});
}

test("Events announces loading until the admin's events arrive", async ({ signIn }) => {
	const { page, email } = await signIn("admin");
	const title = `Welcome reception ${randomUUID().slice(0, 8)}`;
	await seedEvent(email, { title });

	const ready = Promise.withResolvers<void>();

	await page.routeWebSocket("**/sync", (socket) => {
		const server = socket.connectToServer();

		server.onMessage(async (message) => {
			await ready.promise;
			socket.send(message);
		});
	});

	await page.goto("/admin/events");

	const loading = page.getByRole("status", { name: "Loading" });

	await expect(loading).toBeVisible();
	await expect(page.getByText("No upcoming events")).toHaveCount(0);

	const tabs = page.getByRole("tablist", { includeHidden: true }).filter({ visible: true });
	await expect(tabs).toHaveCount(1);

	const pendingBounds = await tabs.boundingBox();
	expect(pendingBounds).not.toBeNull();
	ready.resolve();

	await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
	await expect(loading).toHaveCount(0);
	await expect(page.getByRole("tab", { name: "Upcoming" })).toBeVisible();
	expect(await tabs.boundingBox()).toEqual(pendingBounds);
	await expectMobileBasics(page);
});
