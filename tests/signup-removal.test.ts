import { describe, expect, test } from "bun:test";
import { removalWording, signupActions } from "../lib/signup-removal";

describe("signup removal", () => {
	test("a pending signup offers Approve and Reject", () => {
		expect(signupActions("PENDING")).toEqual([
			{ kind: "approve", label: "Approve" },
			{ kind: "reject", label: "Reject" },
		]);
	});

	test("a scheduled student offers only Remove from Event", () => {
		expect(signupActions("SCHEDULED")).toEqual([
			{ kind: "remove", label: "Remove from Event" },
		]);
	});

	test("rejecting a pending signup says it deletes the request and the student can sign up again", () => {
		expect(removalWording("PENDING")).toEqual({
			title: "Reject Signup",
			description:
				"This deletes the signup request. The student can sign up again while spots are open.",
			confirmLabel: "Reject Signup",
			successTitle: "Signup Rejected",
			successDescription: "The student can sign up again while spots are open",
			failureFallback: "Failed to reject signup",
		});
	});

	test("removing a scheduled student keeps its own wording", () => {
		expect(removalWording("SCHEDULED")).toEqual({
			title: "Remove Student",
			description:
				"Are you sure you want to remove this student from the event? This action cannot be undone.",
			confirmLabel: "Remove Student",
			successTitle: "Student Removed",
			successDescription: "The student has been removed from this event",
			failureFallback: "Failed to remove student",
		});
	});
});
