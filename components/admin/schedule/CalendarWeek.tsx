import FullCalendar from "@fullcalendar/react";
import timeGrid from "@fullcalendar/timegrid";
import interaction, { Draggable } from "@fullcalendar/interaction";
import type { EventApi, EventContentArg } from "@fullcalendar/core";
import { useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { weekTime, weekPlacement } from "@/lib/fullcalendar-week";
import { shiftSheetPreview, QUARTER_HOURS } from "@/lib/people-view";
import { daysOfWeek } from "@/lib/schedule-utils";
import { minutesOf } from "@/lib/coverage";
import { formatTime, formatTimeRange } from "@/lib/date-utils";
import { blockedRangesByWeekday, type SemesterDates } from "@/lib/schedule-conflict-utils";
import type { StaffMember, Shift } from "@/lib/types";
import { StaffFocus } from "./StaffFocus";
import { CoverageStrip, type PickCoverage, type useCoverageStrip } from "./CoverageStrip";
import "./calendar-week.css";

interface Props {
	shifts: Shift[];
	staff: StaffMember[];
	semester: { name: string; dates?: SemesterDates };
	onOpen: (id: string) => void;
	onSlot: (day: number, index: number, end?: number) => void;
	onDay: (day: number) => void;
	onChange: (shifts: Shift[]) => void;
	strip: ReturnType<typeof useCoverageStrip>;
	pick: PickCoverage;
}

const plugins = [timeGrid, interaction];
const quarter = { minutes: 15 };
const hour = { hours: 1 };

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

function useCalendarGestures(
	root: React.RefObject<HTMLElement | null>,
	calendar: React.RefObject<FullCalendar | null>,
) {
	const cancelled = useRef(false);
	const [active, setActive] = useState<string | null>(null);
	useEffect(() => {
		const editor = root.current?.closest<HTMLElement>("[data-week-editor]");

		if (!editor) return undefined;
		const observer = new ResizeObserver(() => calendar.current?.getApi().updateSize());

		if (root.current) observer.observe(root.current);

		const draggable = new Draggable(editor, {
			itemSelector: "[data-roster-id]",
			minDistance: 5,
			longPressDelay: 200,
			eventData: (el) => ({ title: el.textContent ?? "", duration: hour, create: false }),
		});

		function begin(e: PointerEvent) {
			cancelled.current = false;

			if (e.target instanceof Element)
				setActive(e.target.closest<HTMLElement>("[data-roster-id]")?.dataset.rosterId ?? null);
		}

		function stop() {
			setActive(null);
		}

		function escape(e: KeyboardEvent) {
			if (e.key !== "Escape") return;
			cancelled.current = true;
			calendar.current?.getApi().unselect();
			stop();
		}

		editor.addEventListener("pointerdown", begin);
		document.addEventListener("pointerup", stop);
		document.addEventListener("pointercancel", stop);
		document.addEventListener("keydown", escape);

		return () => {
			draggable.destroy();
			observer.disconnect();
			editor.removeEventListener("pointerdown", begin);
			document.removeEventListener("pointerup", stop);
			document.removeEventListener("pointercancel", stop);
			document.removeEventListener("keydown", escape);
		};
	}, [root, calendar]);

	return { active, setActive, cancelled };
}

function place(
	props: Props,
	member: StaffMember,
	range: NonNullable<ReturnType<typeof weekPlacement>>,
	original?: Shift,
) {
	const { shifts, onChange, semester } = props;
	const shift = { ...range, userId: member._id };

	const { problems, warnings } = shiftSheetPreview({
		shift,
		shiftId: original?._id ?? null,
		staffMember: member,
		shifts,
		semester,
	});

	if (problems.length) {
		toast.error(problems.join(" "));

		return;
	}

	if (warnings.length) toast.warning(warnings.join(" "));

	if (original) {
		onChange(shifts.map((s) => (s._id === original._id ? { ...s, ...shift } : s)));

		return;
	}

	onChange([
		...shifts,
		{
			...shift,
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			_id: ("temp-" + crypto.randomUUID()) as Shift["_id"],
			userName: member.name,
			color: member.color,
			zIndex: shifts.length + 1,
		},
	]);
}

function eventLabel({ event, isMirror }: EventContentArg, color?: string) {
	const range = weekPlacement(event.start, event.end);

	if (!range) return event.title;
	const { startTime, endTime } = range;
	const time = formatTimeRange(startTime, endTime);

	const initials = event.title
		.split(/\s+/)
		.slice(0, 2)
		.map((n) => n[0])
		.join("");

	return (
		<div
			className={`@container h-full overflow-hidden rounded-md text-foreground text-xs ${color ? "border-l-[3px] " + color : ""}`}
			title={event.title + " · " + time}
		>
			<div className="truncate font-semibold text-center @[60px]:text-left @[60px]:px-1">
				<span className="@[60px]:hidden">{initials}</span>
				<span className="hidden @[60px]:inline">{event.title}</span>
			</div>
			<div className="hidden @[105px]:block px-1 text-[11px]">{time}</div>
			{isMirror && <div className="px-1">{(minutesOf(endTime) - minutesOf(startTime)) / 60} h</div>}
		</div>
	);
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
				ref={calendar}
				plugins={plugins}
				initialView="timeGridWeek"
				initialDate={weekTime(0, "08:00")}
				timeZone="UTC"
				firstDay={1}
				weekends={false}
				headerToolbar={false}
				allDaySlot={false}
				height="100%"
				nowIndicator={false}
				slotMinTime="08:00"
				slotMaxTime="21:00"
				slotDuration={{ minutes: 30 }}
				snapDuration={quarter}
				slotLabelInterval={hour}
				slotLabelContent={(arg) => formatTime(arg.date.toISOString().slice(11, 16))}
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
				slotEventOverlap={false}
				editable
				eventResizableFromStart
				eventDurationEditable
				eventMinHeight={16}
				selectable
				selectMirror
				selectMinDistance={5}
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
				eventContent={(arg) => eventLabel(arg, original(arg.event.id)?.color)}
				eventClassNames={({ event }) =>
					focus?.highlight && original(event.id)?.userId === focus.highlight
						? ["is-highlighted"]
						: []
				}
				eventDidMount={({ event, el }) => {
					if (!event.id) return;
					el.setAttribute("role", "button");
					el.tabIndex = 0;
					el.setAttribute(
						"aria-label",
						event.title +
							", " +
							formatTimeRange(event.startStr.slice(11, 16), event.endStr.slice(11, 16)),
					);
				}}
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
