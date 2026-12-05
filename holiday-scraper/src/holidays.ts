import { isMonday } from "./dates";
import type { CalendarEvent } from "./sections";

export type Holiday = {
	date: string;
	name: string;
	semester: string;
	isMonday: boolean;
	isSubstitution: boolean;
};

type DayOffKind = "monday-substitution" | "recess" | "holiday";

const HOLIDAY_NAME_BY_KIND: Record<
	DayOffKind,
	(description: string) => string
> = {
	"monday-substitution": () => "Monday Schedule (Substituted)",
	recess: (description) => description,
	holiday: (description) => textBeforeFirstComma(description),
};

export function holidaysOf(event: CalendarEvent, semester: string): Holiday[] {
	const kind = dayOffKindOf(event.description);

	if (kind === null) return [];
	const name = HOLIDAY_NAME_BY_KIND[kind](event.description);

	return event.dates.map((date) => ({
		date,
		name,
		semester,
		isMonday: kind === "holiday" && isMonday(date),
		isSubstitution: kind === "monday-substitution",
	}));
}

function dayOffKindOf(description: string): DayOffKind | null {
	if (/substitut/i.test(description) && /monday/i.test(description)) {
		return "monday-substitution";
	}

	if (/\brecess\b/i.test(description)) return "recess";

	if (/\bholiday\b|classes suspended/i.test(description)) return "holiday";

	return null;
}

function textBeforeFirstComma(text: string): string {
	return text.split(",", 1)[0]?.trim() ?? text;
}
