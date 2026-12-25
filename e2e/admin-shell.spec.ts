import { randomUUID } from "node:crypto";
import { seedEvent } from "./convex";
import { signUpForEvent } from "./flows";
import { expect, expectMobileBasics, test } from "./fixtures";

test("an admin reaches every tab from the main navigation and each is marked as current", async ({
	signIn,
}) => {
	const { page } = await signIn("admin");
	const navigation = page.getByRole("navigation", { name: "Main" });

	const openTab = async (name: string, path: string) => {
		const tab = navigation.getByRole("link", { name, exact: true });

		await tab.click();

		await expect(page).toHaveURL(path);
		await expect(tab).toHaveAttribute("aria-current", "page");
		await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
		await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
	};

	await openTab("Events", "/admin/events");
	await openTab("Schedule", "/admin/schedule");
	await openTab("People", "/admin/people");
	await openTab("Today", "/admin");
});

test("an event manager reaches the Events tab from the main navigation and it is marked as current", async ({
	signIn,
}) => {
	const { page } = await signIn("eventManager");
	const navigation = page.getByRole("navigation", { name: "Main" });
	const tab = navigation.getByRole("link", { name: "Events", exact: true });

	await tab.click();

	await expect(page).toHaveURL("/student/events");
	await expect(tab).toHaveAttribute("aria-current", "page");
	await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);

	await expectMobileBasics(page);
});

test("the Today tab describes the pending signup count", async ({ signIn }) => {
	const [admin, student] = await Promise.all([signIn("admin"), signIn("student")]);
	const title = `Open House ${randomUUID().slice(0, 8)}`;

	await seedEvent(admin.email, { title });
	await signUpForEvent(student.page, title);

	await expect(
		admin.page
			.getByRole("navigation", { name: "Main" })
			.getByRole("link", { name: "Today", exact: true }),
	).toHaveAccessibleDescription(/^\d+ pending signups?$/);
});

test("an event manager's Manage tab describes the pending signup count", async ({ signIn }) => {
	const [manager, student] = await Promise.all([signIn("eventManager"), signIn("student")]);
	const title = `Open House ${randomUUID().slice(0, 8)}`;

	await seedEvent(manager.email, { title });
	await signUpForEvent(student.page, title);

	await expect(
		manager.page
			.getByRole("navigation", { name: "Main" })
			.getByRole("link", { name: "Manage", exact: true }),
	).toHaveAccessibleDescription(/^\d+ pending signups?$/);
});

test("an admin's avatar menu leads to Settings", async ({ signIn }) => {
	const { page } = await signIn("admin");

	await page.getByRole("button", { name: "Account menu" }).click();
	await page.getByRole("menuitem", { name: "Settings" }).click();

	await expect(page).toHaveURL("/admin/settings");
	await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

	await expectMobileBasics(page);
});

test("an event manager's avatar menu has no Settings", async ({ signIn }) => {
	const { page } = await signIn("eventManager");

	await page.getByRole("button", { name: "Account menu" }).click();

	await expect(page.getByRole("menuitem", { name: "Sign Out" })).toBeVisible();
	await expect(page.getByRole("menuitem", { name: "Settings" })).toHaveCount(0);
});

test("an event manager visiting an admin-only page is sent to the student home", async ({ signIn }) => {
	const { page } = await signIn("eventManager");

	await page.goto("/admin/people");

	await expect(page).toHaveURL("/student");
});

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
