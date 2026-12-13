import { expect, test } from "bun:test";
import { fitFilterView } from "../lib/fit-filter";

const none = { class: 0, preference: 0, work: 0 };

test("the fit filter keeps the agenda in view while it checks and when some events fit", () => {
	expect(fitFilterView(undefined)).toEqual({ kind: "checking" });
	expect(fitFilterView({ ids: ["a"], unknown: true, blocked: none })).toEqual({ kind: "results", missingSchedule: true });
});

test("a student with no class schedule is asked to add one rather than shown an empty agenda", () => {
	expect(fitFilterView({ ids: [], unknown: true, blocked: none })).toEqual({ kind: "noSchedule" });
});

test("when nothing fits, the reasons are listed from most to least common", () => {
	expect(fitFilterView({ ids: [], unknown: false, blocked: { class: 1, preference: 3, work: 2 } })).toEqual({
		kind: "noneFit",
		missingSchedule: false,
		reasons: [
			{ source: "preference", count: 3, text: "3 fall in your time off" },
			{ source: "work", count: 2, text: "2 overlap your confirmed work" },
			{ source: "class", count: 1, text: "1 overlaps a class" },
		],
	});
});

test("when no events are open at all, the filter says so instead of blaming the schedule", () => {
	expect(fitFilterView({ ids: [], unknown: false, blocked: none })).toEqual({ kind: "noneOpen" });
	expect(fitFilterView(null)).toEqual({ kind: "unavailable" });
});
