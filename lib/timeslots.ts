export type Timeslot = { startTime: string; endTime: string };

export function sortTimeslots(timeslots: Timeslot[]): Timeslot[] {
	return timeslots.toSorted((a, b) => a.startTime.localeCompare(b.startTime));
}

export function timeslotsOverlap(timeslots: Timeslot[]): boolean {
	const ordered = sortTimeslots(timeslots);

	return ordered.some(
		(slot, index) => index > 0 && slot.startTime < ordered[index - 1].endTime,
	);
}

export function sameTimeslots(first: Timeslot[], second: Timeslot[]): boolean {
	const orderedFirst = sortTimeslots(first);
	const orderedSecond = sortTimeslots(second);

	return (
		orderedFirst.length === orderedSecond.length &&
		orderedFirst.every(
			(slot, index) =>
				slot.startTime === orderedSecond[index].startTime &&
				slot.endTime === orderedSecond[index].endTime,
		)
	);
}
