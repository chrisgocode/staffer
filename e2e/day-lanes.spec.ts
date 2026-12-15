import { seedSemester } from "./convex";
import { expect, expectMobileBasics, test } from "./fixtures";
import { centerOf, openOwnSchedule, touchTap } from "./flows";

test("an admin places a shift from the staff tray and publishes the draft", async ({
	signIn,
}) => {
	const admin = await signIn("admin");
	const staff = await signIn("student");
	const semester = await seedSemester(admin.email);
	const { page } = admin;

	await openOwnSchedule(page, semester);
	await page.getByRole("button", { name: "Day", exact: true }).click();
	await page.getByRole("button", { name: "Wed", exact: true }).click();

	const lane = page.getByRole("button", {
		name: `Place a shift in ${staff.name}'s lane on Wed`,
	});

	await page.getByRole("group", { name: "Staff tray" }).getByRole("button", { name: staff.name }).click();
	await expect(page.getByText(`Tap a time in ${staff.name}'s lane to place an hour`)).toBeVisible();

	await expectMobileBasics(page);

	await lane.scrollIntoViewIfNeeded();
	const box = await lane.boundingBox();

	if (!box) throw new Error("the lane has no box on screen");

	const { x } = await centerOf(lane);
	await touchTap(page, { x, y: box.y + box.height * (1.5 / 13) });

	await expect(page.getByText(`Placed a shift for ${staff.name}`)).toBeVisible();
	await expect(
		page.getByRole("region", { name: `${staff.name}'s lane` }).getByRole("button", {
			name: "9:30 AM – 10:30 AM",
		}),
	).toBeVisible();

	await touchTap(page, { x, y: box.y + box.height * (1.1 / 13) });
	await expect(page.getByText("This conflicts with an existing shift")).toBeVisible();

	await expect(page.getByText("1 unpublished change")).toBeVisible();
	await page.getByRole("button", { name: "Publish" }).click();
	await expect(page.getByText("Schedule published", { exact: true })).toBeVisible();
	await expect(page.getByText("1 unpublished change")).toBeHidden();
});
