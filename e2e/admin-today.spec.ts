import { dateInNewYork } from "../lib/read-only-schedule";
import { randomUUID } from "node:crypto";
import { testIds } from "../lib/test-ids";
import { seedClassSchedule, seedEvent, seedSemester } from "./convex";
import { signUpForEvent, upcomingEvent } from "./flows";
import { expect, expectMobileBasics, test } from "./fixtures";

test("an admin approves one signup and rejects another from Today, and Undo keeps a rejected row", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const title = `Open House ${randomUUID().slice(0, 8)}`;
	await seedEvent(admin.email, { title, spotsTotal: 3 });

	const approved = await signIn("student");
	const rejected = await signIn("student");
	await signUpForEvent(approved.page, title);
	await signUpForEvent(rejected.page, title);

	const { page } = admin;
	await page.goto("/admin");

	const queue = page.getByRole("region", { name: title });
	await expect(queue.getByRole("listitem")).toHaveCount(2);
	await expect(page.getByRole("button", { name: /Need staff this week/ })).toBeVisible();
	await expect(queue.getByText("1 of 3 spots filled after approval")).toHaveCount(2);

	await expectMobileBasics(page);

	await queue.getByRole("button", { name: `Approve ${approved.name}` }).click();
	await expect(queue.getByRole("listitem")).toHaveCount(1);
	await expect(queue.getByText("2 of 3 spots filled after approval")).toBeVisible();

	await queue.getByRole("button", { name: `Reject ${rejected.name}` }).click();
	await expect(queue).toBeHidden();

	const undoToast = page.getByRole("listitem").filter({ hasText: `Rejected ${rejected.name}` });

	await expect(undoToast).toHaveCSS("background-color", /^rgb\(/);

	const toastBox = await undoToast.boundingBox();
	const tabBarBox = await page.getByRole("navigation").filter({ visible: true }).boundingBox();

	expect((toastBox?.y ?? 0) + (toastBox?.height ?? 0)).toBeLessThanOrEqual(tabBarBox?.y ?? 0);
	await undoToast.getByRole("button", { name: "Undo" }).tap();
	await expect(queue.getByRole("button", { name: `Reject ${rejected.name}` })).toBeVisible();

	await page.reload();
	await expect(queue.getByRole("listitem")).toHaveCount(1);

	await expect(
		upcomingEvent(approved.page, title).getByTestId(testIds.signupStatus),
	).toHaveText("Scheduled");
	await expect(
		upcomingEvent(rejected.page, title).getByTestId(testIds.signupStatus),
	).toHaveText("Pending approval");
});

test("bulk approval schedules available students and leaves unknown schedules for review", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const title = `Alumni Breakfast ${randomUUID().slice(0, 8)}`;
	await seedEvent(admin.email, { title, spotsTotal: 1 });

	const first = await signIn("student");
	const second = await signIn("student");
	await seedSemester(admin.email, { startDate: dateInNewYork(), endDate: dateInNewYork(new Date(Date.now() + 14 * 86400000)) });
	await seedClassSchedule(first.email, []);
	await signUpForEvent(second.page, title);
	await signUpForEvent(first.page, title);

	const { page } = admin;
	await page.goto("/admin");

	const queue = page.getByRole("region", { name: title });
	await queue.getByRole("button", { name: "Approve 1 available student" }).click();

	await expect(page.getByText("Approved 1 signup")).toBeVisible();
	await expect(queue.getByRole("listitem")).toHaveCount(1);
	await expect(queue.getByRole("button", { name: "Event full" })).toBeDisabled();
	await expect(queue.getByRole("button", { name: /available students?$/ })).toBeHidden();

	await expectMobileBasics(page);

	await expect(
		upcomingEvent(first.page, title).getByTestId(testIds.signupStatus),
	).toHaveText("Scheduled");
});
