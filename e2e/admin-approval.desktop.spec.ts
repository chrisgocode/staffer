import { randomUUID } from "node:crypto";
import { testIds } from "../lib/test-ids";
import { seedEvent } from "./convex";
import { signUpForEvent, upcomingEvent } from "./flows";
import { expect, expectMobileBasics, test } from "./fixtures";

test("an admin approves a signup from the event page and the student sees it scheduled", async ({
	signIn,
}) => {
	const [admin, student] = await Promise.all([signIn("admin"), signIn("student")]);
	const title = `Open House ${randomUUID().slice(0, 8)}`;
	await seedEvent(admin.email, { title });

	await signUpForEvent(student.page, title);

	await expect(
		upcomingEvent(student.page, title).getByTestId(testIds.signupStatus),
	).toHaveText("Pending approval");

	await admin.page.goto("/admin/events");
	await admin.page.getByRole("link", { name: title, exact: true }).click();
	await expect(admin.page.getByRole("button", { name: "Approve", exact: true })).toBeVisible();

	if (test.info().project.name === "phone") {
		await expectMobileBasics(admin.page);
	}

	await admin.page.getByRole("button", { name: "Approve", exact: true }).click();

	await expect(admin.page.getByText("No pending signups")).toBeVisible();

	await admin.page.getByRole("tab", { name: /Scheduled/ }).click();

	await expect(admin.page.getByTestId(testIds.signupStatus)).toHaveText(
		"Scheduled",
	);

	await expect(
		upcomingEvent(student.page, title).getByTestId(testIds.signupStatus),
	).toHaveText("Scheduled");

	if (test.info().project.name === "phone") {
		await expectMobileBasics(student.page);
	}
});
