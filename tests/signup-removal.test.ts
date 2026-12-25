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

	test("a pending signup is rejected and a scheduled student is removed", () => {
		expect(removalWording("PENDING")).toMatchObject({
			title: "Reject Signup",
			confirmLabel: "Reject Signup",
		});
		expect(removalWording("SCHEDULED")).toMatchObject({
			title: "Remove Student",
			confirmLabel: "Remove Student",
		});
	});
});
