import { randomUUID } from "node:crypto";
import { seedEvent, seedSemester, seedStaffSchedule } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";

test("a signed-in student reaches the student home", async ({ signIn }) => {
	const { page } = await signIn("student");

	await expect(page).toHaveURL("/student");
	await expect(page.getByRole("link", { name: "Schedule", exact: true })).toBeVisible();

	await expectMobileBasics(page);
});

test("a signed-in event manager reaches the student home", async ({
	signIn,
}) => {
	const { page } = await signIn("eventManager");

	await expect(page).toHaveURL("/student");
	await expect(page.getByRole("link", { name: "Manage" })).toBeVisible();

	await expectMobileBasics(page);
});

test("a signed-in admin reaches the admin home", async ({ signIn }) => {
	const { page } = await signIn("admin");

	await expect(page).toHaveURL("/admin");
	await expect(page.getByRole("heading", { name: "Approvals" })).toBeVisible();

	await expectMobileBasics(page);
});

test("a student's schedule page meets the mobile basics", async ({
	signIn,
}) => {
	const { page, email } = await signIn("student");
	const admin = await signIn("admin");
	await seedSemester(admin.email);

	await seedStaffSchedule(admin.email, {
		shifts: [
			{
				staffEmail: email,
				dayOfWeek: 1,
				startTime: "09:00",
				endTime: "13:00",
			},
		],
	});

	await page.goto("/student/schedule");
	await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);

	await expectMobileBasics(page);
});

test("a student's settings page meets the mobile basics", async ({
	signIn,
}) => {
	const { page } = await signIn("student");

	await page.goto("/student/settings");
	await expect(page.getByRole("heading", { name: "Me" })).toBeVisible();
	await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);

	await expectMobileBasics(page);
});

test("an admin's schedule page meets the mobile basics", async ({
	signIn,
}) => {
	const { page, email } = await signIn("admin");
	const student = await signIn("student");
	await seedSemester(email);

	await seedStaffSchedule(email, {
		shifts: [
			{
				staffEmail: student.email,
				dayOfWeek: 1,
				startTime: "09:00",
				endTime: "13:00",
			},
		],
	});

	await page.goto("/admin/schedule");
	await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);

	await expectMobileBasics(page);
});

test("the events week calendar names each event by what it shows and meets the mobile basics", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const { page } = await signIn("student");
	const title = `Open House ${randomUUID().slice(0, 8)}`;
	await seedEvent(admin.email, {
		title,
		daysFromToday: 0,
		startTime: "10:00",
		endTime: "12:00",
		spotsTotal: 4,
	});

	await page.goto("/student/events");
	await expect(page.getByRole("button", { name: "Agenda", exact: true })).toHaveAttribute("aria-pressed", "true");
	await page.getByRole("button", { name: "Calendar", exact: true }).click();
	await page.getByRole("tab", { name: "Week" }).click();

	await expect(
		page.getByRole("button", {
			name: `${title} from 10:00 AM to 12:00 PM, 0/4 spots filled`,
		}),
	).toBeVisible();

	await expectMobileBasics(page);
});

test("an admin's settings page meets the mobile basics", async ({ signIn }) => {
	const { page } = await signIn("admin");

	await page.goto("/admin/settings");
	await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

	await expectMobileBasics(page);
});

for (const role of ["eventManager", "admin"] as const) {
	test(`an event's page meets the mobile basics for an ${role}`, async ({
		signIn,
	}) => {
		const { page, email } = await signIn(role);
		const title = `Open House ${randomUUID().slice(0, 8)}`;
		const eventId = await seedEvent(email, { title });

		await page.goto(`/admin/event/${eventId}`);
		await expect(page.getByText(title, { exact: true })).toBeVisible();

		await expectMobileBasics(page);
	});
}

test.describe("on a device far from New York", () => {
	test.use({ timezoneId: "Pacific/Kiritimati" });

	test("the events calendar opens on today in New York", async ({ signIn }) => {
		const admin = await signIn("admin");
		const { page } = await signIn("student");
		const title = `Coffee Hour ${randomUUID().slice(0, 8)}`;

		await seedEvent(admin.email, { title, daysFromToday: 0, startTime: "10:00", endTime: "11:00" });
		await page.goto("/student/events");

		await page.getByRole("button", { name: "Calendar", exact: true }).click();
		await expect(page.getByRole("button", { name: new RegExp(`^${title} from`) }).first()).toBeVisible();
	});
});
