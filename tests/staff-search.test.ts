import { describe, expect, test } from "bun:test";
import { createStaffSearch } from "../lib/staff-search";

describe("schedule staff search", () => {
	const jordan = { name: "Jordan Rivera", id: 1 };
	const alex = { name: "Alex Rivra", id: 2 };
	const jose = { name: "José Martínez", id: 3 };
	const staff = [jordan, alex, jose];
	const search = createStaffSearch(staff);

	test("a missed letter still matches, with the exact surname first", () => {
		expect(search("  RIVRA ")).toEqual([alex, jordan]);
	});

	test("matches a surname without accents", () => {
		expect(search("martinez")).toEqual([jose]);
	});

	test("clearing the search restores the original roster order", () => {
		expect(search("   ")).toEqual(staff);
	});

	test("unrelated text returns no staff", () => {
		expect(search("nobody matches")).toEqual([]);
	});
});
