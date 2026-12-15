import { randomUUID } from "node:crypto";
import { seedEvent } from "./convex";
import { upcomingEvent } from "./flows";
import { expect, expectMobileBasics, test } from "./fixtures";

const TABS = [
	{ name: "Home", path: "/student", from: "/student/events" },
	{ name: "Events", path: "/student/events", from: "/student" },
	{ name: "Schedule", path: "/student/schedule", from: "/student" },
	{ name: "Me", path: "/student/settings", from: "/student" },
];

for (const { name, path, from } of TABS) {
	test(`a student reaches the ${name} tab from the main navigation and it is marked as current`, async ({
		signIn,
	}) => {
		const { page } = await signIn("student");
		const navigation = page.getByRole("navigation", { name: "Main" });
		const tab = navigation.getByRole("link", { name, exact: true });

		await page.goto(from);
		await tab.click();

		await expect(page).toHaveURL(path);
		await expect(tab).toHaveAttribute("aria-current", "page");
		await expect(navigation.locator("[aria-current=page]")).toHaveCount(1);
		await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
		await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);

		if (test.info().project.name === "phone") await expectMobileBasics(page);
	});
}

test("the Events page lists upcoming events and Home no longer does", async ({
	signIn,
}) => {
	const manager = await signIn("eventManager");
	const title = `Open House ${randomUUID().slice(0, 8)}`;

	await seedEvent(manager.email, { title });

	const { page } = await signIn("student");
	const navigation = page.getByRole("navigation", { name: "Main" });

	await expect(upcomingEvent(page, title)).toHaveCount(0);

	await navigation.getByRole("link", { name: "Events", exact: true }).click();

	await expect(upcomingEvent(page, title)).toBeVisible();
});

test("scrolling the Events page collapses its large title into the top bar", async ({
	signIn,
}) => {
	test.skip(test.info().project.name !== "phone");

	const manager = await signIn("eventManager");
	const title = `Open House ${randomUUID().slice(0, 8)}`;

	await seedEvent(manager.email, { title });
	await seedEvent(manager.email, { title: "Afternoon " + randomUUID(), daysFromToday: 8 });

	const { page } = await signIn("student");

	await page
		.getByRole("navigation", { name: "Main" })
		.getByRole("link", { name: "Events", exact: true })
		.click();
	await expect(upcomingEvent(page, title)).toBeVisible();

	const topBar = page.getByRole("banner");

	await expect(topBar.getByText("Events", { exact: true })).toBeHidden();

	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

	await expect(topBar.getByText("Events", { exact: true })).toBeVisible();
});

test("on a phone the navigation is a bar along the bottom edge", async ({
	signIn,
}) => {
	test.skip(test.info().project.name !== "phone");

	const { page } = await signIn("student");
	const box = await page.getByRole("navigation", { name: "Main" }).boundingBox();
	const viewport = page.viewportSize();

	expect(box?.x).toBe(0);
	expect(box?.width).toBe(viewport?.width);
	expect((box?.y ?? 0) + (box?.height ?? 0)).toBe(viewport?.height);

	await expect(page.locator("meta[name=viewport]")).toHaveAttribute(
		"content",
		/viewport-fit=cover/,
	);
});

test("on a desktop the navigation is a sidebar down the left edge", async ({
	signIn,
}) => {
	test.skip(test.info().project.name !== "desktop");

	const { page } = await signIn("student");
	const box = await page.getByRole("navigation", { name: "Main" }).boundingBox();
	const viewport = page.viewportSize();

	expect(box?.x).toBe(0);
	expect(box?.y).toBe(0);
	expect(box?.height).toBe(viewport?.height);
	expect(box?.width).toBeLessThan((viewport?.width ?? 0) / 4);
});

test("an event manager gets a Manage tab that leads to the admin page", async ({
	signIn,
}) => {
	const { page } = await signIn("eventManager");

	await page.goto("/student");
	await page
		.getByRole("navigation", { name: "Main" })
		.getByRole("link", { name: "Manage", exact: true })
		.click();

	await expect(page).toHaveURL("/admin");
});

test("on a desktop the sidebar collapses to its icons, stays collapsed across pages and expands again", async ({
	signIn,
}) => {
	test.skip(test.info().project.name !== "desktop");

	const { page } = await signIn("student");
	const navigation = page.getByRole("navigation", { name: "Main" });
	const eventsTab = navigation.getByRole("link", { name: "Events", exact: true });
	const expandedWidth = (await navigation.boundingBox())?.width ?? 0;

	await navigation.getByRole("button", { name: "Collapse sidebar" }).click();

	await expect(navigation.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute(
		"aria-expanded",
		"false",
	);
	await expect.poll(async () => (await navigation.boundingBox())?.width).toBeLessThan(expandedWidth / 2);
	await expect(eventsTab.locator("svg")).toBeVisible();

	await eventsTab.click();
	await expect(page).toHaveURL("/student/events");
	await page.reload();

	await expect(eventsTab).toHaveAttribute("aria-current", "page");
	await expect(navigation.getByRole("button", { name: "Expand sidebar" })).toBeVisible();

	await navigation.getByRole("button", { name: "Expand sidebar" }).click();

	await expect.poll(async () => (await navigation.boundingBox())?.width).toBe(expandedWidth);
	await expect
		.poll(async () => (await navigation.getByText("Events", { exact: true }).boundingBox())?.width)
		.toBeGreaterThan(20);
});
