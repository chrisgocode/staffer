import FullCalendar from "@fullcalendar/react";
import type { EventApi } from "@fullcalendar/core";
import { useRef } from "react";
import { columnOf, columnPlacement, weekTime } from "@/lib/fullcalendar-week";
import { QUARTER_HOURS } from "@/lib/people-view";
import { minutesOf } from "@/lib/coverage";
import { blockedRangesByWeekday } from "@/lib/schedule-conflict-utils";
import type { StaffMember } from "@/lib/types";
import { AvailableStaff, DayPicker } from "./DayLanes";
import {
	gridOptions,
	place,
	ShiftLabel,
	useCalendarGestures,
	type Draft,
} from "./calendar-editing";

interface Props extends Draft {
	day: number;
	onDayChange: (day: number) => void;
	staff: StaffMember[];
	onOpen: (id: string) => void;
	onSlot: (member: StaffMember, index: number, end?: number) => void;
	focus: { day: number; time: string; note: string } | null;
}

function laneEvents({ day, staff, shifts, semester, focus }: Props) {
	const lane = new Map(staff.map((member, index) => [member._id, index]));
	const focused = focus?.day === day ? focus : null;

	return [
		...shifts.flatMap((s) => {
			const column = lane.get(s.userId);

			if (s.dayOfWeek !== day || column === undefined) return [];

			return [
				{
					id: s._id,
					title: s.userName,
					start: weekTime(column, s.startTime),
					end: weekTime(column, s.endTime),
				},
			];
		}),
		...staff.flatMap((member, column) =>
			blockedRangesByWeekday(member, semester)[day].map((b) => ({
				start: weekTime(column, b.startTime),
				end: weekTime(column, b.endTime),
				display: "background",
				title: b.source === "class" ? "Class" : "Preference",
				classNames: [b.source === "class" ? "blocked-class" : "blocked-preference"],
			})),
		),
		...(focused
			? staff.map((_, column) => ({
					start: weekTime(column, focused.time),
					end: weekTime(column, QUARTER_HOURS[QUARTER_HOURS.indexOf(focused.time) + 1]),
					display: "background",
					classNames: ["coverage-focus"],
				}))
			: []),
	];
}

export default function CalendarDay(props: Props) {
	const { day, onDayChange, staff, shifts, semester, onOpen, onSlot, focus } = props;
	const calendar = useRef<FullCalendar>(null);
	const root = useRef<HTMLElement>(null);
	const { cancelled } = useCalendarGestures(root, calendar);
	const original = (id: string) => shifts.find((s) => s._id === id);

	const placement = (start: Date | null, end: Date | null) =>
		columnPlacement(start, end, staff.length);

	function edit(
		{ event, revert, jsEvent }: { event: EventApi; revert: () => void; jsEvent: MouseEvent },
		copy = false,
	) {
		const range = placement(event.start, event.end);
		const shift = original(event.id);
		revert();

		if (!range || !shift || cancelled.current) return;
		const { column, startTime, endTime } = range;

		place(
			props,
			staff[column],
			{ dayOfWeek: day, startTime, endTime },
			copy && jsEvent.altKey ? undefined : shift,
		);
	}

	function hoursOn(member: StaffMember) {
		const minutes = shifts
			.filter((s) => s.userId === member._id && s.dayOfWeek === day)
			.reduce((total, s) => total + minutesOf(s.endTime) - minutesOf(s.startTime), 0);

		return minutes / 60;
	}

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
			<section
				ref={root}
				aria-label="Day schedule"
				className="calendar-week min-h-0 min-w-0 flex-1 overflow-hidden rounded-lg border"
			>
				<FullCalendar
					{...gridOptions}
					key={staff.length + ":" + day}
					ref={calendar}
					views={{
						lanes: { type: "timeGrid", duration: { days: staff.length } },
					}}
					initialView="lanes"
					initialDate={weekTime(0, "08:00")}
					scrollTime={focus?.day === day ? focus.time : "08:00"}
					dayHeaderContent={({ date }) => {
						const member = staff.at(columnOf(date));

						if (!member) return null;

						return (
							<div className="truncate px-1 py-2 text-xs" title={member.name}>
								<div className="truncate font-semibold">{member.name}</div>
								<div className="text-muted-foreground">{hoursOn(member)} h</div>
							</div>
						);
					}}
					events={laneEvents(props)}
					selectAllow={({ start, end }) => Boolean(placement(start, end))}
					dateClick={({ date }) => {
						const member = staff.at(columnOf(date));

						if (member) onSlot(member, QUARTER_HOURS.indexOf(date.toISOString().slice(11, 16)));
					}}
					select={({ start, end }) => {
						calendar.current?.getApi().unselect();
						const range = placement(start, end);

						if (cancelled.current || !range) return;

						place(props, staff[range.column], {
							dayOfWeek: day,
							startTime: range.startTime,
							endTime: range.endTime,
						});
					}}
					eventContent={(arg) => {
						const range = placement(arg.event.start, arg.event.end);

						if (!range) return arg.event.title;

						return (
							<ShiftLabel
								arg={arg}
								lane
								color={original(arg.event.id)?.color}
								startTime={range.startTime}
								endTime={range.endTime}
							/>
						);
					}}
					eventClick={({ event }) => {
						if (event.id) onOpen(event.id);
					}}
					eventDrop={(arg) => edit(arg, true)}
					eventResize={(arg) => edit(arg)}
				/>
			</section>
		</div>
	);
}
