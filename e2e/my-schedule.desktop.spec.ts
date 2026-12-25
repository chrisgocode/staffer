import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { dateInNewYork } from "../lib/read-only-schedule";
import { seedSemester, seedStaffSchedule } from "./convex";
import { test, expect, expectMobileBasics } from "./fixtures";
import { centerOf, touchDrag } from "./flows";

test("the published grid is available at 768px", async ({ signIn }) => {
	test.skip(test.info().project.name !== "desktop");
	const { page } = await signIn("student");
	await page.setViewportSize({ width: 768, height: 800 });
	await page.goto("/student/schedule");
	await expect(
		page.getByRole("region", { name: "Weekly staff schedule" }),
	).toBeVisible();
});

test("swipe a week to a shift and show coworkers with Everyone", async ({
	signIn,
}) => {
	test.skip(test.info().project.name !== "phone");

	const [admin, { page, email }, peer] = await Promise.all([
		signIn("admin"),
		signIn("student"),
		signIn("student"),
	]);

	const monday = startOfWeek(parseISO(dateInNewYork()), { weekStartsOn: 1 });
	const iso = (offset: number) => format(addDays(monday, offset), "yyyy-MM-dd");
	await seedSemester(admin.email, { startDate: iso(-7), endDate: iso(28) });
	await seedStaffSchedule(admin.email, {
		shifts: [
			{ staffEmail: email, dayOfWeek: 0, startTime: "09:00", endTime: "12:00" },
			{ staffEmail: peer.email, dayOfWeek: 0, startTime: "13:00", endTime: "15:00" },
		],
	});
	await page.goto("/student/schedule");
	const strip = page.getByRole("group", { name: "Week days" });
	await expect(strip).toBeVisible();
	await strip.getByRole("button", { name: /Monday,/ }).click();
	const center = await centerOf(strip);
	await touchDrag(
		page,
		{ x: center.x + 100, y: center.y },
		{ x: center.x - 100, y: center.y },
	);
	await expect(
		page.getByRole("heading", { name: format(addDays(monday, 7), "EEEE, MMMM d") }),
	).toBeVisible();
	await expect(page.getByRole("button", { name: /Your shift/ })).toBeVisible();
	await expect(page.getByText(peer.name, { exact: true })).toBeHidden();
	await page.getByRole("button", { name: "Everyone", exact: true }).click();
	await expect(page.getByText(peer.name, { exact: true })).toBeVisible();
	await expectMobileBasics(page);
	const handle = await centerOf(page.getByRole("button", { name: "Expand month" }));
	await touchDrag(page, handle, { x: handle.x, y: handle.y + 70 });
	await expect(page.getByRole("group", { name: "Month days" })).toBeVisible();
	await expectMobileBasics(page);
});
