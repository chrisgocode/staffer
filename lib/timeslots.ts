export type Timeslot = { startTime: string; endTime: string };

/** Slots earliest first. Times are zero-padded "HH:MM", so strings sort in time order. */
export function sortTimeslots(timeslots: Timeslot[]): Timeslot[] {
	return timeslots.toSorted((a, b) => a.startTime.localeCompare(b.startTime));
}

/**
 * Whether any two slots share time. Slots that only touch, one ending as the
 * next starts, don't overlap.
 *
 * Shared by the signup mutations and the event dialog so the form and the
 * server can't disagree.
 */
export function timeslotsOverlap(timeslots: Timeslot[]): boolean {
	const ordered = sortTimeslots(timeslots);

	return ordered.some(
		(slot, index) => index > 0 && slot.startTime < ordered[index - 1].endTime,
	);
}
