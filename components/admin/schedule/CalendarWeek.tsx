import { useContext, useMemo, useState } from "react";
import { QUARTER_HOURS } from "@/lib/people-view";
import { daysOfWeek } from "@/lib/schedule-utils";
import { blockedRangesByWeekday } from "@/lib/schedule-conflict-utils";
import { StaffFocus } from "./StaffFocus";
import { CoverageStrip, type PickCoverage, type useCoverageStrip } from "./CoverageStrip";
import { blockedEvent, type Draft, place, ScheduleCalendar, shiftEvent } from "./ScheduleCalendar";

interface Props extends Draft {
	onOpen: (id: string) => void;
	onSlot: (day: number, index: number, end?: number) => void;
	onDay: (day: number) => void;
	strip: ReturnType<typeof useCoverageStrip>;
	pick: PickCoverage;
}

export default function CalendarWeek({ onOpen, onSlot, onDay, strip, pick, ...draft }: Props) {
	const { staff, shifts, semester } = draft;
	const focus = useContext(StaffFocus);
	const [held, setHeld] = useState<string | null>(null);
	const selected = focus?.member ?? null;
	const member = staff.find((s) => s._id === held) ?? selected;

	const shiftEvents = useMemo(() => shifts.map((s) => shiftEvent(s, s.dayOfWeek)), [shifts]);

	const backgroundEvents = useMemo(
		() =>
			member
				? Object.values(blockedRangesByWeekday(member, semester))
						.flat()
						.map((range) => blockedEvent(range, range.dayOfWeek))
				: [],
		[member, semester],
	);

	return (
		<ScheduleCalendar
			{...draft}
			label="Weekly schedule"
			columns={daysOfWeek.length}
			shiftEvents={shiftEvents}
			backgroundEvents={backgroundEvents}
			dayOf={(column) => column}
			ownerAt={(_, shift) => (shift ? staff.find((s) => s._id === shift.userId) : member)}
			header={(day) => (
				<>
					<button
						type="button"
						className="w-full py-3 text-sm font-semibold hover:text-primary"
						onClick={() => onDay(day)}
					>
						{daysOfWeek[day]}
					</button>
					{strip.enabled && (
						<CoverageStrip day={day} settings={strip.settings} shifts={shifts} pick={pick} />
					)}
				</>
			)}
			onSlot={onSlot}
			onDraw={(day, placement) => {
				if (selected) place(draft, selected, placement);
				else
					onSlot(
						day,
						QUARTER_HOURS.indexOf(placement.startTime),
						QUARTER_HOURS.indexOf(placement.endTime),
					);
			}}
			onOpen={onOpen}
			onHold={setHeld}
			onHover={focus?.hover}
			highlight={focus?.highlight}
		/>
	);
}
