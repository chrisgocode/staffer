import { describe, expect, test } from "bun:test";
import { normalizeEmail } from "../convex/accessControl";

describe("access control email parsing", () => {
	test("normalizes emails", () => {
		expect(normalizeEmail("  Person@BU.EDU ")).toBe("person@bu.edu");
	});
});
