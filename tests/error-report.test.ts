import { describe, expect, test } from "bun:test";
import { ConvexError } from "convex/values";
import { convexFailureReport } from "../lib/error-report";

describe("which Convex failures are reported as exceptions", () => {
	test("an intentional application error, such as a full event, is not reported", () => {
		expect(convexFailureReport(new ConvexError("This event is full"))).toBeNull();
	});

	test("an unexpected server failure is reported with its function and request ID", () => {
		const failedSignup = new Error(
			"[CONVEX M(signups:signUp)] [Request ID: 4f2a9c1e7b3d5a60] Server Error\n  Called by client",
		);

		expect(convexFailureReport(failedSignup)).toEqual({
			convex_function: "signups:signUp",
			convex_request_id: "4f2a9c1e7b3d5a60",
		});
	});

	test("a failure from outside Convex is reported without Convex details", () => {
		expect(convexFailureReport(new TypeError("Failed to fetch"))).toEqual({});
	});
});
