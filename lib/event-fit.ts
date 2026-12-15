import type { Timeslot } from "./timeslots";

export type Impact = Timeslot & { source: "class" | "preference" | "work" };

export function selectedOverlaps(overlaps: Impact[], slots: Timeslot[]) {
	if (!slots.length) return overlaps;

	return slots.flatMap((slot) => overlaps.flatMap((item) => {
		const startTime = slot.startTime > item.startTime ? slot.startTime : item.startTime;
		const endTime = slot.endTime < item.endTime ? slot.endTime : item.endTime;

		return startTime < endTime ? [{ source: item.source, startTime, endTime }] : [];
	}));
}
