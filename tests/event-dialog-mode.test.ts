import { describe, expect, test } from "bun:test";
import { eventDialogMode } from "../lib/event-dialog-mode";
import { timeslotsOverlap } from "../lib/timeslots";

describe("event dialog mode", () => {
	test.each([
		{ isStudent: false, hasSignup: false, signupAction: null, mode: "view" },
		{ isStudent: false, hasSignup: true, signupAction: "edit", mode: "view" },
		{ isStudent: true, hasSignup: false, signupAction: null, mode: "signUp" },
		// An action left over from a signup that is gone means nothing.
		{ isStudent: true, hasSignup: false, signupAction: "confirmCancel", mode: "signUp" },
		{ isStudent: true, hasSignup: true, signupAction: null, mode: "viewSignup" },
		{ isStudent: true, hasSignup: true, signupAction: "edit", mode: "edit" },
		{ isStudent: true, hasSignup: true, signupAction: "confirmCancel", mode: "confirmCancel" },
	] as const)("$isStudent / signup $hasSignup / $signupAction is $mode", ({ mode, ...state }) => {
		expect(eventDialogMode(state)).toBe(mode);
	});
});

const slot = (startTime: string, endTime: string) => ({ startTime, endTime });

describe("timeslot overlap", () => {
	test("tells overlapping, nested, touching and apart slots apart", () => {
		expect(timeslotsOverlap([slot("10:00", "12:00"), slot("11:00", "13:00")])).toBe(true);
		expect(timeslotsOverlap([slot("11:00", "12:00"), slot("10:00", "13:00")])).toBe(true);
		expect(timeslotsOverlap([slot("10:00", "11:00"), slot("11:00", "12:00")])).toBe(false);
		expect(timeslotsOverlap([slot("12:00", "13:00"), slot("10:00", "11:00")])).toBe(false);
		expect(timeslotsOverlap([slot("10:00", "11:00")])).toBe(false);
	});
});
