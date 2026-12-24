import { testIds } from "../lib/test-ids";
import { seedSemester, seedStaffSchedule } from "./convex";
import { expect, test } from "./fixtures";
import {
	centerOf,
	expectShiftTimes,
	gridPoint,
	mouseDrag,
	openOwnSchedule,
	touchDrag,
	touchTap,
} from "./flows";

const MINIMUM_HANDLE_SIZE = 24;

test.use({ hasTouch: true, viewport: { width: 1280, height: 1400 } });

test.skip(({ isMobile }) => isMobile, "the week grid editor is a desktop layout");

test("an admin places a staff member by touch, resizes the shift and deletes it from its details", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const staff = await signIn("student");
	const semester = await seedSemester(admin.email);
	await openOwnSchedule(admin.page, semester);

	const { page } = admin;

	const shift = page.getByTestId(testIds.scheduleShift).filter({ hasText: staff.name });

	const member = page.getByTestId(testIds.staffMember).filter({ hasText: staff.name });
	await member.scrollIntoViewIfNeeded();

	await expect(async () => {
		await touchDrag(page, await centerOf(member), await gridPoint(page, "Wednesday", 10));

		await expect(shift).toHaveCount(1, { timeout: 2000 });
	}).toPass();

	await expect(page.getByText(/^Edited by/)).toBeVisible();

	await expectShiftTimes(page, shift, { start: "10:00 AM", end: "11:00 AM" });

	const endHandle = shift.getByTestId(testIds.shiftResizeEnd);
	const handleBox = await endHandle.boundingBox();

	expect(handleBox?.height).toBeGreaterThanOrEqual(MINIMUM_HANDLE_SIZE);

	await touchDrag(page, await centerOf(endHandle), await gridPoint(page, "Wednesday", 12));

	await expectShiftTimes(page, shift, { start: "10:00 AM", end: "12:00 PM" });

	await touchDrag(
		page,
		await centerOf(shift.getByTestId(testIds.shiftResizeStart)),
		await gridPoint(page, "Wednesday", 9),
	);

	await expectShiftTimes(page, shift, { start: "9:00 AM", end: "12:00 PM" });

	await touchTap(page, await centerOf(shift));

	const details = page.getByRole("dialog", { name: `${staff.name}'s shift` });

	await details.getByRole("button", { name: "Delete shift" }).click();

	await expect(shift).toHaveCount(0);

	await page.getByRole("button", { name: "Undo" }).click();

	await expect(shift).toHaveCount(1);
});

test("the open semester stays selected when another semester becomes the default", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const { page } = admin;

	const semester = await seedSemester(admin.email, {
		semester: "Fall 2026",
		startDate: "2000-01-01",
		endDate: "2100-12-31",
	});

	await openOwnSchedule(page, semester);

	const earlier = await seedSemester(admin.email, {
		semester: "Summer 2026",
		startDate: "1999-01-01",
		endDate: "2100-12-31",
	});

	const picker = page.getByRole("combobox", { name: "Semester" });

	await picker.click();
	await expect(page.getByRole("option", { name: earlier, exact: true })).toBeVisible();
	await page.keyboard.press("Escape");

	await expect(picker).toHaveText(semester);
});

test("an admin moves a shift to another day with the mouse", async ({ signIn }) => {
	const admin = await signIn("admin");
	const staff = await signIn("student");
	const semester = await seedSemester(admin.email);

	await seedStaffSchedule(admin.email, {
		shifts: [
			{
				staffEmail: staff.email,
				dayOfWeek: 0,
				startTime: "10:00",
				endTime: "12:00",
			},
		],
	});

	await openOwnSchedule(admin.page, semester);

	const { page } = admin;

	const shift = page.getByTestId(testIds.scheduleShift).filter({ hasText: staff.name });

	await expectShiftTimes(page, shift, { start: "10:00 AM", end: "12:00 PM" });

	await mouseDrag(page, await centerOf(shift), await gridPoint(page, "Thursday", 14));

	await expectShiftTimes(
		page,
		page
			.getByRole("region", { name: "Thursday" })
			.getByTestId(testIds.scheduleShift)
			.filter({ hasText: staff.name }),
		{ start: "2:00 PM", end: "4:00 PM" },
	);
});

test("an admin adds a shift from the staff list with the keyboard", async ({ signIn }) => {
	const admin = await signIn("admin");
	const staff = await signIn("student");
	const semester = await seedSemester(admin.email);
	const { page } = admin;

	await openOwnSchedule(page, semester);

	const add = page.getByRole("button", { name: `Add a shift for ${staff.name}` });
	await add.focus();
	await page.keyboard.press("Enter");

	const sheet = page.getByRole("dialog", { name: `New shift for ${staff.name}` });
	await sheet.getByLabel("Day").selectOption("Thursday");
	await sheet.getByRole("button", { name: "Add shift" }).press("Enter");

	await expect(sheet).toBeHidden();
	await expectShiftTimes(
		page,
		page.getByTestId(testIds.scheduleShift).filter({ hasText: staff.name }),
		{ start: "10:00 AM", end: "12:00 PM" },
	);
});

test("a scheduler can highlight a student and inspect Friday without losing the selection", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const staff = await signIn("student");
	const semester = await seedSemester(admin.email);
	const { page } = admin;
	await openOwnSchedule(page, semester);
	const highlight = page.getByRole("button", { name: "Highlight " + staff.name });
	await highlight.click();
	await expect(highlight).toHaveAttribute("aria-pressed", "true");
	await page.getByRole("button", { name: "Friday", exact: true }).click();
	await expect(page.getByRole("button", { name: "Fri", exact: true })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await page.getByRole("button", { name: "Week", exact: true }).click();
	await expect(highlight).toHaveAttribute("aria-pressed", "true");
});

test("a scheduler can copy a shift, undo and cancel a drag in fullscreen", async ({ signIn }) => {
	const { page, email } = await signIn("admin");
	const staff = await signIn("student");
	const semester = await seedSemester(email);
	await seedStaffSchedule(email, {
		shifts: [{ staffEmail: staff.email, dayOfWeek: 0, startTime: "10:00", endTime: "12:00" }],
	});
	await openOwnSchedule(page, semester);
	await page.getByRole("button", { name: "Schedule options" }).click();
	await page.getByRole("button", { name: "Enter fullscreen" }).click();
	const shifts = page.getByTestId(testIds.scheduleShift).filter({ hasText: staff.name });
	const start = await centerOf(shifts);
	const destination = await gridPoint(page, "Tuesday", 11);
	await page.keyboard.down("Alt");
	await mouseDrag(page, start, destination);
	await page.keyboard.up("Alt");
	await expect(shifts).toHaveCount(2);
	await page.keyboard.press("Control+z");
	await expect(shifts).toHaveCount(1);
	const from = await centerOf(shifts);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(destination.x, destination.y, { steps: 8 });
	await page.keyboard.press("Escape");
	await page.mouse.up();
	await expect(
		page
			.getByRole("region", { name: "Monday" })
			.getByTestId(testIds.scheduleShift)
			.filter({ hasText: staff.name }),
	).toHaveCount(1);
	await page.getByRole("button", { name: "Exit fullscreen" }).click();
	await page
		.getByRole("button", { name: "New shift Tuesday 10:00 AM", exact: true })
		.press("Enter");
	await page.getByRole("dialog").getByRole("button", { name: staff.name }).click();
	await expect(page.getByRole("dialog").getByLabel("Start")).toHaveValue("10:00");
});

test("the whole week editor fits a laptop screen and later hours scroll inside the grid", async ({
	signIn,
}) => {
	const { page, email } = await signIn("admin");
	const semester = await seedSemester(email);
	await page.setViewportSize({ width: 1470, height: 798 });
	await openOwnSchedule(page, semester);
	const week = page.getByRole("region", { name: "Weekly schedule" });
	await expect(page.getByLabel("Hourly coverage")).toBeHidden();
	const options = page.getByRole("button", { name: "Schedule options" });
	await expect(options).toBeVisible();

	const overflow = () =>
		page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);

	expect(await overflow()).toBe(0);
	await page.setViewportSize({ width: 1280, height: 680 });
	await options.click();
	await page.getByLabel("Show staff").uncheck();
	await expect(page.getByRole("searchbox")).toBeHidden();
	await page.getByLabel("Hourly coverage").check();
	await page.keyboard.press("Escape");
	await expect(page.getByLabel("Hourly coverage")).toBeHidden();
	expect(await overflow()).toBe(0);
	await week.evaluate((element) => {
		element.scrollTop = element.scrollHeight;
	});
	await expect(week.getByText("8:00 PM", { exact: true })).toBeInViewport();
	await expect(week.getByRole("button", { name: "Friday", exact: true })).toBeInViewport();
	await page.getByRole("button", { name: "Schedule options" }).click();
	await page.getByRole("button", { name: "Enter fullscreen" }).click();
	await expect(week).toBeInViewport({ ratio: 1 });
});
