import { expect, test } from "bun:test";
import { rosterHours } from "../lib/people-view";

test("the median includes unscheduled students and hours sort from least scheduled", () => {
	const staff = [
		{ _id: "a", name: "Yuna" },
		{ _id: "b", name: "Maha" },
	];

	const result = rosterHours(
		staff,
		[{ userId: "a", dayOfWeek: 1, startTime: "08:30", endTime: "11:00" }],
		"hours",
	);

	expect(result.median).toBe(1.25);
	expect(result.rows.map((row) => row.member.name)).toEqual(["Maha", "Yuna"]);
});
