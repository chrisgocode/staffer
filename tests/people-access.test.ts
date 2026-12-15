import { describe, expect, test } from "bun:test";
import { manageEventsUnavailableReason, parsePastedEmails } from "../lib/people-access";

describe("pasted emails", () => {
	test("split on commas, semicolons, spaces and new lines", () => {
		expect(parsePastedEmails("ana@bu.edu, ben@bu.edu;cy@bu.edu\n\tdee@bu.edu  eli@bu.edu").emails).toEqual([
			"ana@bu.edu",
			"ben@bu.edu",
			"cy@bu.edu",
			"dee@bu.edu",
			"eli@bu.edu",
		]);
	});

	test("are lower-cased and keep their first position when repeated", () => {
		expect(parsePastedEmails("Ana@BU.edu\nben@bu.edu\nana@bu.edu")).toEqual({
			emails: ["ana@bu.edu", "ben@bu.edu"],
			repeated: ["ana@bu.edu"],
			invalid: [],
		});
	});

	test("take the address out of a Name <address> entry", () => {
		expect(parsePastedEmails("cy@bu.edu, Ana Lopez <ana@bu.edu>, <ben@bu.edu>").emails).toEqual([
			"cy@bu.edu",
			"ana@bu.edu",
			"ben@bu.edu",
		]);
	});

	test("report entries that are not email addresses", () => {
		expect(parsePastedEmails("ana@bu.edu, ben@, @bu.edu, cy at bu.edu")).toEqual({
			emails: ["ana@bu.edu"],
			repeated: [],
			invalid: ["ben@", "@bu.edu", "cy", "at", "bu.edu"],
		});
	});

	test("are empty for blank text", () => {
		expect(parsePastedEmails(" \n , ")).toEqual({ emails: [], repeated: [], invalid: [] });
	});
});

describe("why Manage events is unavailable", () => {
	const student = { role: "STUDENT" as const, status: "ACTIVE" as const, userId: "user-1" };

	test("is nothing for an active student who has signed in", () => {
		expect(manageEventsUnavailableReason(student)).toBeNull();
	});

	test("explains that administrators already manage events", () => {
		expect(manageEventsUnavailableReason({ ...student, role: "ADMIN" })).toBe(
			"Administrators already manage events",
		);
	});

	test("explains that access must be restored first", () => {
		expect(manageEventsUnavailableReason({ ...student, status: "REVOKED" })).toBe(
			"Restore access to change this",
		);
	});

	test("explains that it waits for the first sign-in", () => {
		expect(manageEventsUnavailableReason({ ...student, userId: undefined })).toBe(
			"Available after their first sign-in",
		);
	});
});
