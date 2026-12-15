import type { Impact } from "./event-fit";

type Source = Impact["source"];

export type FitList = { ids: string[]; unknown: boolean; blocked: Record<Source, number> };

const phrasing: Record<Source, [string, string]> = {
	class: ["overlaps a class", "overlap a class"],
	work: ["overlaps your confirmed work", "overlap your confirmed work"],
	preference: ["falls in your time off", "fall in your time off"],
};

export function fitFilterView(result: FitList | null | undefined) {
	if (result === undefined) return { kind: "checking" } as const;

	if (!result) return { kind: "unavailable" } as const;

	if (result.ids.length) return { kind: "results", missingSchedule: result.unknown } as const;

	const sources: Source[] = ["class", "work", "preference"];

	const reasons = sources
		.flatMap((source) => {
			const count = result.blocked[source];

			return count ? [{ source, count, text: `${count} ${phrasing[source][count === 1 ? 0 : 1]}` }] : [];
		})
		.toSorted((a, b) => b.count - a.count);

	if (reasons.length) return { kind: "noneFit", missingSchedule: result.unknown, reasons } as const;

	if (result.unknown) return { kind: "noSchedule" } as const;

	return { kind: "noneOpen" } as const;
}
