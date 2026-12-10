import type { BlockedTimeRange } from "@/lib/schedule-conflict-utils";
import {
	GRID_END_HOUR,
	GRID_START_HOUR,
	getShiftPosition,
} from "@/lib/schedule-utils";

interface BlockedTimeOverlayProps {
	blockedRanges: BlockedTimeRange[];
	dayIndex: number;
}

function clampTimeToScheduleRange(time: string): string {
	const [hours, minutes] = time.split(":").map(Number);
	const totalMinutes = hours * 60 + minutes;

	const minMinutes = GRID_START_HOUR * 60;
	const maxMinutes = GRID_END_HOUR * 60;

	const clampedMinutes = Math.max(
		minMinutes,
		Math.min(totalMinutes, maxMinutes),
	);

	const clampedHours = Math.floor(clampedMinutes / 60);
	const clampedMins = clampedMinutes % 60;

	return `${clampedHours.toString().padStart(2, "0")}:${clampedMins.toString().padStart(2, "0")}`;
}

export function BlockedTimeOverlay({
	blockedRanges,
	dayIndex,
}: BlockedTimeOverlayProps) {
	return (
		<div className="absolute inset-0 pointer-events-none">
			{blockedRanges
				.filter((range) => range.dayOfWeek === dayIndex)
				.map((range) => {
					const clampedStart = clampTimeToScheduleRange(range.startTime);
					const clampedEnd = clampTimeToScheduleRange(range.endTime);

					const fallsOutsideTheGrid = clampedStart >= clampedEnd;

					if (fallsOutsideTheGrid) {
						return null;
					}

					const position = getShiftPosition(clampedStart, clampedEnd);
					const isPreference = range.source === "preference";
					const label = isPreference ? "Preference" : "Class Time";

					const bgColor = isPreference
						? "bg-amber-500/20 bg-stripe-pattern"
						: "bg-red-500/20 bg-stripe-pattern";

					const borderColor = isPreference
						? "border-amber-400/50"
						: "border-red-400/50";

					const textColor = isPreference ? "text-amber-700" : "text-red-600";

					return (
						<div
							key={`${range.source}-${range.startTime}-${range.endTime}`}
							className={`absolute left-0 right-0 ${bgColor} border-2 ${borderColor} rounded-md`}
							style={{
								top: position.top,
								height: position.height,
							}}
						>
							<div className="flex items-center justify-center h-full">
								<span
									className={`text-xs font-semibold ${textColor} bg-white/80 px-2 py-1 rounded`}
								>
									{label}
								</span>
							</div>
						</div>
					);
				})}
		</div>
	);
}
