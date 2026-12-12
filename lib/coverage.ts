import { GRID_END_HOUR, GRID_START_HOUR } from "./schedule-utils";

type Placement = { userId: string; dayOfWeek: number; startTime: string; endTime: string };

const WEEKDAY_INDEXES = [0, 1, 2, 3, 4];

export function minutesOf(time: string) {
	const [hours, minutes] = time.split(":").map(Number);

	return hours * 60 + minutes;
}

export function coverage(shifts: Placement[]) {
	return Array.from({ length: (GRID_END_HOUR - GRID_START_HOUR) * 2 }, (_, index) => {
		const start = GRID_START_HOUR * 60 + index * 30;
		const end = start + 30;

		const cells = WEEKDAY_INDEXES.map((day) => {
			const onShift = new Set(
				shifts
					.values()
					.filter(
						(shift) =>
							shift.dayOfWeek === day &&
							minutesOf(shift.startTime) < end &&
							minutesOf(shift.endTime) > start,
					)
					.map((shift) => shift.userId),
			);

			return { day, count: onShift.size, zero: onShift.size === 0 };
		});

		return {
			time: `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`,
			cells,
		};
	});
}
