type LayoutShift = {
	_id: string;
	dayOfWeek: number;
	startTime: string;
	endTime: string;
};

export interface ShiftLayout {
	column: number;
	totalColumns: number;
	width: string;
	left: string;
}

const SHIFT_GUTTER = "4px";

const SHIFT_GUTTERS_BOTH_SIDES = "8px";

export function shiftsOverlap(
	shift1: LayoutShift,
	shift2: LayoutShift,
): boolean {
	if (shift1.dayOfWeek !== shift2.dayOfWeek) {
		return false;
	}

	const start1 = parseTimeToMinutes(shift1.startTime);
	const end1 = parseTimeToMinutes(shift1.endTime);
	const start2 = parseTimeToMinutes(shift2.startTime);
	const end2 = parseTimeToMinutes(shift2.endTime);

	return start1 < end2 && start2 < end1;
}

function parseTimeToMinutes(time: string): number {
	if (!/^\d{1,2}:\d{2}$/.test(time)) {
		throw new Error(`Invalid time format: ${time}. Expected HH:MM or H:MM`);
	}

	const [hours, minutes] = time.split(":").map(Number);

	if (
		isNaN(hours) ||
		isNaN(minutes) ||
		hours < 0 ||
		hours > 23 ||
		minutes < 0 ||
		minutes > 59
	) {
		throw new Error(`Invalid time values: ${time}`);
	}

	return hours * 60 + minutes;
}

type Interval = { _id: string; start: number; end: number };

export function calculateShiftLayout(
	shifts: LayoutShift[],
	dayIndex: number,
): Map<string, ShiftLayout> {
	const intervals: Interval[] = [];
	const minutes = new Map<string, number>();

	function time(value: string) {
		const known = minutes.get(value);

		if (known !== undefined) return known;
		const parsed = parseTimeToMinutes(value);
		minutes.set(value, parsed);

		return parsed;
	}

	for (const shift of shifts) {
		if (shift.dayOfWeek !== dayIndex) continue;

		intervals.push({
			_id: shift._id,
			start: time(shift.startTime),
			end: time(shift.endTime),
		});
	}

	const sorted = intervals.toSorted((a, b) => a.start - b.start || b.end - a.end);
	const layouts = new Map<string, ShiftLayout>();
	let first = 0;

	while (first < sorted.length) {
		let end = sorted[first].end;
		let next = first + 1;

		while (next < sorted.length && sorted[next].start < end) {
			end = Math.max(end, sorted[next].end);
			next++;
		}

		if (next === first + 1) layouts.set(sorted[first]._id, FULL_WIDTH_LAYOUT);
		else placeGroup(sorted.slice(first, next), layouts);
		first = next;
	}

	return layouts;
}

const FULL_WIDTH_LAYOUT: ShiftLayout = {
	column: 0,
	totalColumns: 1,
	width: `calc(100% - ${SHIFT_GUTTERS_BOTH_SIDES})`,
	left: SHIFT_GUTTER,
};

function placeGroup(group: Interval[], layouts: Map<string, ShiftLayout>) {
	const ends: number[] = [];

	const columns = group.map(({ start, end }) => {
		const free = ends.findIndex((until) => until <= start);
		const column = free < 0 ? ends.length : free;
		ends[column] = end;

		return column;
	});

	const totalColumns = ends.length;
	const width = `calc(${100 / totalColumns}% - ${SHIFT_GUTTERS_BOTH_SIDES})`;

	for (const [index, shift] of group.entries()) {
		const column = columns[index];
		layouts.set(shift._id, {
			column,
			totalColumns,
			width,
			left: `calc(${(column * 100) / totalColumns}% + ${SHIFT_GUTTER})`,
		});
	}
}
