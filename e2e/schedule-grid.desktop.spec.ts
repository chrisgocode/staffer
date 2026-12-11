import { testIds } from "../lib/test-ids";
import { seedSemester, seedStaffSchedule } from "./convex";
import { expect, test } from "./fixtures";
import {
	centerOf,
	expectShiftTimes,
	gridPoint,
	mouseDrag,
	touchDrag,
	touchTap,
} from "./flows";

const MINIMUM_HANDLE_SIZE = 24;

test.use({ hasTouch: true, viewport: { width: 1280, height: 1400 } });

test.skip(
	({ isMobile }) => isMobile,
	"the week grid editor is a desktop layout",
);

test("an admin places a staff member by touch, resizes the shift and deletes it from its details", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const staff = await signIn("student");
	await seedSemester(admin.email);
	await admin.page.goto("/admin/schedule");

	const { page } = admin;
	const shift = page.getByTestId(testIds.scheduleShift);

	await touchDrag(
		page,
		await centerOf(
			page.getByTestId(testIds.staffMember).filter({ hasText: staff.name }).first(),
		),
		await gridPoint(page, "Wednesday", 10),
	);

	await expect(page.getByText(/^Edited by/)).toBeVisible();

	await expectShiftTimes(page, shift, { start: "10:00 AM", end: "11:00 AM" });

	const endHandle = shift.getByTestId(testIds.shiftResizeEnd);
	const handleBox = await endHandle.boundingBox();

	expect(handleBox?.height).toBeGreaterThanOrEqual(MINIMUM_HANDLE_SIZE);

	await touchDrag(
		page,
		await centerOf(endHandle),
		await gridPoint(page, "Wednesday", 12),
	);

	await expectShiftTimes(page, shift, { start: "10:00 AM", end: "12:00 PM" });

	await touchDrag(
		page,
		await centerOf(shift.getByTestId(testIds.shiftResizeStart)),
		await gridPoint(page, "Wednesday", 9),
	);

	await expectShiftTimes(page, shift, { start: "9:00 AM", end: "12:00 PM" });

	await touchTap(page, await centerOf(shift));

	const details = page.getByRole("dialog", { name: "Shift Details" });

	await details.getByRole("button", { name: "Delete shift" }).click();

	await expect(shift).toHaveCount(0);
});

test("an admin moves a shift to another day with the mouse", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const staff = await signIn("student");
	await seedSemester(admin.email);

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

	await admin.page.goto("/admin/schedule");

	const { page } = admin;
	const shift = page.getByTestId(testIds.scheduleShift);

	await expectShiftTimes(page, shift, { start: "10:00 AM", end: "12:00 PM" });

	await mouseDrag(
		page,
		await centerOf(shift),
		await gridPoint(page, "Thursday", 14),
	);

	await expectShiftTimes(
		page,
		page.getByRole("region", { name: "Thursday" }).getByTestId(testIds.scheduleShift),
		{ start: "2:00 PM", end: "4:00 PM" },
	);
});
