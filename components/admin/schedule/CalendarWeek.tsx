import FullCalendar from "@fullcalendar/react";
import type { EventApi } from "@fullcalendar/core";
import { useContext, useRef } from "react";
import { weekTime, weekPlacement } from "@/lib/fullcalendar-week";
import { QUARTER_HOURS } from "@/lib/people-view";
import { daysOfWeek } from "@/lib/schedule-utils";
import { blockedRangesByWeekday } from "@/lib/schedule-conflict-utils";
import type { StaffMember } from "@/lib/types";
import { StaffFocus } from "./StaffFocus";
import { CoverageStrip, type PickCoverage, type useCoverageStrip } from "./CoverageStrip";
import {
	gridOptions,
	place,
	ShiftLabel,
	useCalendarGestures,
	type Draft,
} from "./calendar-editing";

interface Props extends Draft {
	staff: StaffMember[];
	onOpen: (id: string) => void;
	onSlot: (day: number, index: number, end?: number) => void;
	onDay: (day: number) => void;
	strip: ReturnType<typeof useCoverageStrip>;
	pick: PickCoverage;
}

function calendarEvents({ shifts, semester }: Props, member: StaffMember | null) {
	const blocks = member ? Object.values(blockedRangesByWeekday(member, semester)).flat() : [];

	return [
		...shifts.map((s) => ({
			id: s._id,
			title: s.userName,
			start: weekTime(s.dayOfWeek, s.startTime),
			end: weekTime(s.dayOfWeek, s.endTime),
		})),
		...blocks.map((b) => ({
			start: weekTime(b.dayOfWeek, b.startTime),
			end: weekTime(b.dayOfWeek, b.endTime),
			display: "background",
			title: b.source === "class" ? "Class" : "Preference",
			classNames: [b.source === "class" ? "blocked-class" : "blocked-preference"],
		})),
	];
}

export default function CalendarWeek(props: Props) {
	const { staff, shifts, onOpen, onSlot, onDay, strip, pick } = props;
	const calendar = useRef<FullCalendar>(null);
	const root = useRef<HTMLElement>(null);
	const focus = useContext(StaffFocus);
	const { active, setActive, cancelled } = useCalendarGestures(root, calendar);
	const selected = focus?.member ?? null;
	const member = staff.find((s) => s._id === active) ?? selected;
	const original = (id: string) => shifts.find((s) => s._id === id);

	function edit(
		{ event, revert, jsEvent }: { event: EventApi; revert: () => void; jsEvent: MouseEvent },
		copy = false,
	) {
		const range = weekPlacement(event.start, event.end);
		const shift = original(event.id);
		const owner = staff.find((s) => s._id === shift?.userId);
		revert();

		if (range && owner && shift && !cancelled.current)
			place(props, owner, range, copy && jsEvent.altKey ? undefined : shift);
	}

	return (
		<section
			ref={root}
			aria-label="Weekly schedule"
			className="calendar-week min-h-0 min-w-0 overflow-hidden rounded-lg border"
		>
			<FullCalendar
				{...gridOptions}
				ref={calendar}
				initialView="timeGridWeek"
				initialDate={weekTime(0, "08:00")}
				weekends={false}
				dayHeaderContent={({ date }) => {
					const day = date.getUTCDay() - 1;

					return (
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
					);
				}}
				events={calendarEvents(props, member)}
				selectAllow={({ start, end }) => Boolean(weekPlacement(start, end))}
				dateClick={({ date }) =>
					onSlot(date.getUTCDay() - 1, QUARTER_HOURS.indexOf(date.toISOString().slice(11, 16)))
				}
				select={({ start, end }) => {
					calendar.current?.getApi().unselect();
					const range = weekPlacement(start, end);

					if (cancelled.current || !range) return;

					if (selected) place(props, selected, range);
					else
						onSlot(
							range.dayOfWeek,
							QUARTER_HOURS.indexOf(range.startTime),
							QUARTER_HOURS.indexOf(range.endTime),
						);
				}}
				droppable
				dropAccept="[data-roster-id]"
				drop={({ draggedEl, date }) => {
					const owner = staff.find((s) => s._id === draggedEl.dataset.rosterId);

					const end = new Date(
						Math.min(date.getTime() + 3600000, Date.parse(weekTime(date.getUTCDay() - 1, "21:00"))),
					);

					const range = weekPlacement(date, end);

					if (owner && range && !cancelled.current) place(props, owner, range);
				}}
				eventContent={(arg) => {
					const range = weekPlacement(arg.event.start, arg.event.end);

					if (!range) return arg.event.title;

					return (
						<ShiftLabel
							arg={arg}
							color={original(arg.event.id)?.color}
							startTime={range.startTime}
							endTime={range.endTime}
						/>
					);
				}}
				eventClassNames={({ event }) =>
					focus?.highlight && original(event.id)?.userId === focus.highlight
						? ["is-highlighted"]
						: []
				}
				eventClick={({ event }) => {
					if (event.id) onOpen(event.id);
				}}
				eventMouseEnter={({ event }) => focus?.hover(original(event.id)?.userId ?? null)}
				eventMouseLeave={() => focus?.hover(null)}
				eventDragStart={({ event }) => setActive(original(event.id)?.userId ?? null)}
				eventResizeStart={({ event }) => setActive(original(event.id)?.userId ?? null)}
				eventDrop={(arg) => edit(arg, true)}
				eventResize={(arg) => edit(arg)}
			/>
		</section>
	);
}
