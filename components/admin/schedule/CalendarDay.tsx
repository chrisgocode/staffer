import { useMemo, useState } from "react";
import { usePointerPressed } from "@/hooks/use-pointer-pressed";
import { weekTime } from "@/lib/fullcalendar-week";
import { lostAccessNote, QUARTER_HOURS, shiftSheetPreview } from "@/lib/people-view";
import { minutesOf } from "@/lib/coverage";
import { formatTime } from "@/lib/date-utils";
import { daysOfWeek } from "@/lib/schedule-utils";
import { blockedRangesByWeekday, type SemesterDates } from "@/lib/schedule-conflict-utils";
import type { Shift, StaffMember } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { DayPicker } from "./DayLanes";
import { blockedEvent, type Draft, place, ScheduleCalendar, shiftEvent } from "./ScheduleCalendar";

interface Props extends Draft {
	day: number;
	onDayChange: (day: number) => void;
	onOpen: (id: string) => void;
	onSlot: (member: StaffMember, index: number, end?: number) => void;
	focus: { day: number; time: string; note: string } | null;
}

const KEYBOARD_SHIFT_START = QUARTER_HOURS.indexOf("10:00");

export default function CalendarDay({ day, onDayChange, onOpen, onSlot, focus, ...draft }: Props) {
	const { staff, shifts, semester } = draft;
	const pressed = usePointerPressed();
	const [lanes, setLanes] = useState(staff);

	if (!pressed && lanes !== staff) setLanes(staff);

	const memberAt = (column: number) => staff.find((member) => member._id === lanes.at(column)?._id);

	const shiftEvents = useMemo(
		() =>
			shifts.flatMap((shift) => {
				const column = lanes.findIndex((member) => member._id === shift.userId);

				return shift.dayOfWeek === day && column >= 0 ? [shiftEvent(shift, column)] : [];
			}),
		[shifts, lanes, day],
	);

	const backgroundEvents = useMemo(
		() =>
			lanes.flatMap((member, column) => [
				...blockedRangesByWeekday(member, semester)[day].map((range) =>
					blockedEvent(range, column),
				),
				...(focus?.day === day
					? [
							{
								start: weekTime(column, focus.time),
								end: weekTime(column, QUARTER_HOURS[QUARTER_HOURS.indexOf(focus.time) + 1]),
								display: "background",
								classNames: ["coverage-focus"],
							},
						]
					: []),
			]),
		[lanes, semester, day, focus],
	);

	function hoursOn(member: StaffMember) {
		const minutes = shifts
			.filter((s) => s.userId === member._id && s.dayOfWeek === day)
			.reduce((total, s) => total + minutesOf(s.endTime) - minutesOf(s.startTime), 0);

		return minutes / 60;
	}

	if (!lanes.length) return <output className="p-3 text-sm">No staff available</output>;

	return (
		<div data-week-editor="" className="flex min-h-0 flex-1 flex-col gap-3">
			<DayPicker day={day} onDayChange={onDayChange} />
			{focus && (
				<>
					<output className="text-sm">{focus.note}</output>
					<AvailableStaff
						time={focus.time}
						day={day}
						shifts={shifts}
						staff={staff}
						semester={semester}
						pick={(member) => onSlot(member, QUARTER_HOURS.indexOf(focus.time))}
					/>
				</>
			)}
			<ScheduleCalendar
				{...draft}
				key={lanes.length}
				label="Day schedule"
				columns={lanes.length}
				lanes
				scrollTime={focus?.time}
				shiftEvents={shiftEvents}
				backgroundEvents={backgroundEvents}
				dayOf={() => day}
				ownerAt={memberAt}
				header={(column) => {
					const member = memberAt(column);

					if (member?.lostAccess)
						return (
							<div title={lostAccessNote(member.name)} className="w-full px-1 py-2 text-xs">
								<span className="line-clamp-2 font-semibold break-words">{member.name}</span>
								<span className="block text-warn">No access</span>
							</div>
						);

					return (
						member && (
							<button
								type="button"
								aria-label={`Add a shift for ${member.name}, ${hoursOn(member)} h on ${daysOfWeek[day]}`}
								title={member.name}
								className="w-full px-1 py-2 text-xs hover:text-primary"
								onClick={() => onSlot(member, KEYBOARD_SHIFT_START)}
							>
								<span className="line-clamp-2 font-semibold break-words">{member.name}</span>
								<span className="block text-muted-foreground">{hoursOn(member)} h</span>
							</button>
						)
					);
				}}
				onSlot={(column, index) => {
					const member = memberAt(column);

					if (member && !member.lostAccess) onSlot(member, index);
				}}
				onDraw={(column, placement) => {
					const member = memberAt(column);

					if (member) place(draft, member, placement);
				}}
				onOpen={onOpen}
			/>
		</div>
	);
}

function AvailableStaff({
	time,
	day,
	shifts,
	staff,
	semester,
	pick,
}: {
	time: string;
	day: number;
	shifts: Shift[];
	staff: StaffMember[];
	semester: { name: string; dates?: SemesterDates };
	pick: (member: StaffMember) => void;
}) {
	const endTime = QUARTER_HOURS[QUARTER_HOURS.indexOf(time) + 1];

	const available = staff.filter((staffMember) => {
		const preview = shiftSheetPreview({
			shift: {
				userId: staffMember._id,
				dayOfWeek: day,
				startTime: time,
				endTime,
			},
			shiftId: null,
			staffMember,
			semester,
			shifts,
		});

		return !preview.problems.length && !preview.warnings.length;
	});

	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			Available {formatTime(time)} – {formatTime(endTime)}
			{available.length
				? available.map((member) => (
						<Button key={member._id} variant="outline" onClick={() => pick(member)}>
							{member.name}
						</Button>
					))
				: " · No staff free"}
		</div>
	);
}
