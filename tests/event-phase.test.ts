import { describe, expect, test } from "bun:test";
import { eventPhase } from "../lib/event-phase";

describe("eventPhase", () => {
	test("an event dated before today is past", () => {
		expect(eventPhase({ date: "2026-03-09" }, "2026-03-10")).toBe("past");
	});

	test("an event dated today is still upcoming", () => {
		expect(eventPhase({ date: "2026-03-10" }, "2026-03-10")).toBe("upcoming");
	});
});
