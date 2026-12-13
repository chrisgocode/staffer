import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { dateInNewYork } from "../lib/read-only-schedule";
import { seedSemester, seedStaffSchedule } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";

test("a coworker covers a shift once an admin approves", async ({ signIn }) => {
	const admin = await signIn("admin");
	const requester = await signIn("student");
	const volunteer = await signIn("student");
	const monday = startOfWeek(parseISO(dateInNewYork()), { weekStartsOn: 1 });
	const iso = (offset: number) => format(addDays(monday, offset), "yyyy-MM-dd");
	await seedSemester(admin.email, { startDate: iso(-7), endDate: iso(35) });
	await seedStaffSchedule(admin.email, {
		shifts: [{ staffEmail: requester.email, dayOfWeek: 2, startTime: "09:00", endTime: "12:00" }],
	});

	await requester.page.goto("/student/schedule");
	await requester.page.getByRole("button", { name: "Ask for coverage" }).click();
	const sheet = requester.page.getByRole("dialog", { name: "Ask for coverage" });
	await sheet.getByRole("radio").last().check();
	await sheet.getByLabel("Note for coworkers (optional)").fill("Midterm that morning");
	await sheet.getByRole("button", { name: "Send request" }).click();
	await expect(sheet).toBeHidden();
	await expect(requester.page.getByText("Waiting for a volunteer")).toBeVisible();

	await volunteer.page.goto("/student/schedule");

	const open = volunteer.page
		.getByRole("region", { name: "Shift coverage" })
		.getByRole("listitem")
		.filter({ hasText: requester.name });

	await open.getByRole("button", { name: /^Not for me/ }).click();
	await expect(open).toBeHidden();
	await volunteer.page.getByRole("button", { name: "Undo" }).click();
	await expect(open).toBeVisible();
	await open.getByRole("button", { name: "Offer to cover" }).click();
	await expect(open.getByRole("button", { name: "Withdraw offer" })).toBeVisible();

	if (test.info().project.name === "phone") await expectMobileBasics(volunteer.page);

	await admin.page.goto("/admin");

	const card = admin.page
		.getByRole("region", { name: "Coverage requests" })
		.getByRole("listitem")
		.filter({ hasText: `${requester.name} needs cover` });

	await card.getByRole("button", { name: "Approve" }).click();
	await expect(card).toBeHidden();

	await expect(requester.page.getByText(`Covered by ${volunteer.name}`)).toBeVisible();
});
