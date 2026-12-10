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

function earliestStartThenLongestFirst(a: LayoutShift, b: LayoutShift) {
	return (
		a.startTime.localeCompare(b.startTime) || b.endTime.localeCompare(a.endTime)
	);
}

export function calculateShiftLayout(
	shifts: LayoutShift[],
	dayIndex: number,
): Map<string, ShiftLayout> {
	const dayShifts = shifts
		.filter((s) => s.dayOfWeek === dayIndex)
		.toSorted(earliestStartThenLongestFirst);

	return new Map(
		chainsOfOverlappingShifts(dayShifts).flatMap((chain) =>
			chain.length === 1
				? [[chain[0]._id, FULL_WIDTH_LAYOUT] as const]
				: sideBySideLayouts(chain),
		),
	);
}

const FULL_WIDTH_LAYOUT: ShiftLayout = {
	column: 0,
	totalColumns: 1,
	width: `calc(100% - ${SHIFT_GUTTERS_BOTH_SIDES})`,
	left: SHIFT_GUTTER,
};

function chainsOfOverlappingShifts(sortedShifts: LayoutShift[]) {
	const placed = new Set<string>();
	const chains: LayoutShift[][] = [];

	for (const shift of sortedShifts) {
		if (placed.has(shift._id)) continue;
		placed.add(shift._id);
		const chain = [shift];

		for (const linked of chain) {
			const newlyOverlapping = sortedShifts.filter(
				(other) =>
					!placed.has(other._id) &&
					other._id !== linked._id &&
					shiftsOverlap(linked, other),
			);

			for (const other of newlyOverlapping) placed.add(other._id);
			chain.push(...newlyOverlapping);
		}

		chains.push(chain);
	}

	return chains;
}

function sideBySideLayouts(chain: LayoutShift[]) {
	const columns = assignColumnsToShifts(chain);
	const totalColumns = Math.max(...columns.values()) + 1;

	return chain.map((shift) => {
		const column = columns.get(shift._id) ?? 0;

		const layout: ShiftLayout = {
			column,
			totalColumns,
			width: `calc(${100 / totalColumns}% - ${SHIFT_GUTTERS_BOTH_SIDES})`,
			left: `calc(${(column * 100) / totalColumns}% + ${SHIFT_GUTTER})`,
		};

		return [shift._id, layout] as const;
	});
}

function assignColumnsToShifts(shifts: LayoutShift[]): Map<string, number> {
	const columnAssignments = new Map<string, number>();
	const columnEndTimes: string[] = [];

	for (const shift of shifts.toSorted(earliestStartThenLongestFirst)) {
		const freeColumn = columnEndTimes.findIndex(
			(endTime) => endTime <= shift.startTime,
		);

		const column = freeColumn === -1 ? columnEndTimes.length : freeColumn;
		columnEndTimes[column] = shift.endTime;
		columnAssignments.set(shift._id, column);
	}

	return columnAssignments;
}
