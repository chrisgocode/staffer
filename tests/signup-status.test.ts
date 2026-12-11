import { describe, expect, test } from "bun:test";
import { signupStatusView } from "../lib/signup-status";

describe("signup status", () => {
	test("a pending signup reads Pending approval with a dashed clock in the warn role", () => {
		expect(signupStatusView("PENDING")).toEqual({
			word: "Pending approval",
			shape: "dashedClock",
			role: "warn",
		});
	});

	test("a scheduled signup reads Scheduled with a filled check in the ok role", () => {
		expect(signupStatusView("SCHEDULED")).toEqual({
			word: "Scheduled",
			shape: "filledCheck",
			role: "ok",
		});
	});
});
