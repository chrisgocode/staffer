import { GRID_END_HOUR, GRID_START_HOUR, timeSlots } from "./schedule-utils";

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

export interface CoverageSettings {
	start: string;
	end: string;
	target: number;
}

function coverageStatus(count: number, target: number) {
	if (!count) return "Uncovered";

	if (!target) return "Staffed";

	return count < target ? "Below target" : "Covered";
}

export function hourlyCoverage(shifts: Placement[], day: number, settings: CoverageSettings) {
	const daily = shifts.filter((s) => s.dayOfWeek === day);

	return timeSlots.map((hour) => {
		const quarters = ["00", "15", "30", "45"].map((minute) => {
			const time = hour.slice(0, 3) + minute;

			const count = new Set(
				daily
					.values()
					.filter((s) => s.startTime <= time && s.endTime > time)
					.map((s) => s.userId),
			).size;

			return { time, count };
		});

		const lowest = quarters.reduce((a, b) => (a.count <= b.count ? a : b));
		const closed = hour < settings.start || hour >= settings.end;

		return {
			...lowest,
			hour,
			status: closed ? "Closed" : coverageStatus(lowest.count, settings.target),
		} as const;
	});
}
