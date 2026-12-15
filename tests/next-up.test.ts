import { expect, test } from "bun:test";
import { workLabel } from "../lib/next-up";

const shift = { date: "2026-03-10", startTime: "14:00", endTime: "17:00" };

test("next up counts down to the start, then to the end in New York", () => {
	expect(workLabel(shift, "2026-03-10T11:45")).toBe("In 2h 15m");
	expect(workLabel(shift, "2026-03-10T16:40")).toBe("Now · 20 min left");
	expect(workLabel(shift, "2026-03-09T23:59")).toBe("Tomorrow");
});
