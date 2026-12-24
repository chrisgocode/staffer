import FullCalendar from "@fullcalendar/react";
import timeGrid from "@fullcalendar/timegrid";
import interaction, { Draggable } from "@fullcalendar/interaction";
import type {
	CalendarApi,
	CalendarOptions,
	EventApi,
	EventContentArg,
	EventInput,
	EventSourceApi,
} from "@fullcalendar/core";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { minutesOf } from "@/lib/coverage";
import { formatTime, formatTimeRange } from "@/lib/date-utils";
import { columnOf, columnPlacement, weekTime } from "@/lib/fullcalendar-week";
import { QUARTER_HOURS } from "@/lib/people-view";
import { placeShift, weeklyHoursWith, type Placement } from "@/lib/shift-placement";
import type { BlockedTimeRange, SemesterDates } from "@/lib/schedule-conflict-utils";
import type { StaffMember, Shift } from "@/lib/types";
import "./calendar-week.css";

export interface Draft {
	staff: StaffMember[];
	shifts: Shift[];
	semester: { name: string; dates?: SemesterDates };
	onChange: (shifts: Shift[]) => void;
}

interface Props extends Draft {
	label: string;
	columns: number;
	lanes?: boolean;
	scrollTime?: string;
	shiftEvents: EventInput[];
	backgroundEvents: EventInput[];
	header: (column: number) => ReactNode;
	dayOf: (column: number) => number;
	ownerAt: (column: number, shift?: Shift) => StaffMember | null | undefined;
	onSlot: (column: number, index: number, end?: number) => void;
	onDraw: (column: number, placement: Placement) => void;
	onOpen: (id: string) => void;
	onHold?: (userId: string | null) => void;
	onHover?: (userId: string | null) => void;
	highlight?: string | null;
}

const LiveCalendar = createContext<(Props & { copying: boolean }) | null>(null);

function hoursOf({ startTime, endTime }: Pick<Placement, "startTime" | "endTime">) {
	return (minutesOf(endTime) - minutesOf(startTime)) / 60;
}

export function shiftEvent(shift: Shift, column: number): EventInput {
	return {
		id: shift._id,
		title: shift.userName,
		start: weekTime(column, shift.startTime),
		end: weekTime(column, shift.endTime),
	};
}

export function blockedEvent(range: BlockedTimeRange, column: number): EventInput {
	return {
		start: weekTime(column, range.startTime),
		end: weekTime(column, range.endTime),
		display: "background",
		title: range.source === "class" ? "Class" : "Preference",
		classNames: [range.source === "class" ? "blocked-class" : "blocked-preference"],
	};
}

export function place(
	{ shifts, onChange, semester }: Draft,
	member: StaffMember,
	placement: Placement,
	moved?: Shift,
) {
	const placed = placeShift(
		{
			shifts,
			semester,
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			newShiftId: ("temp-" + crypto.randomUUID()) as Shift["_id"],
		},
		member,
		placement,
		moved,
	);

	if (placed.problems.length) {
		toast.error(placed.problems.join(" "));

		return;
	}

	if (placed.warnings.length) toast.warning(placed.warnings.join(" "));
	onChange(placed.shifts);
}

const gridOptions: CalendarOptions = {
	plugins: [timeGrid, interaction],
	timeZone: "UTC",
	headerToolbar: false,
	allDaySlot: false,
	height: "100%",
	initialView: "columns",
	initialDate: weekTime(0, "08:00"),
	slotMinTime: "08:00",
	slotMaxTime: "21:00",
	slotDuration: { minutes: 15 },
	slotLabelInterval: { hours: 1 },
	slotLabelContent: (arg) => formatTime(arg.date.toISOString().slice(11, 16)),
	slotEventOverlap: false,
	editable: true,
	eventResizableFromStart: true,
	eventMinHeight: 16,
	longPressDelay: 200,
	selectable: true,
	selectMirror: true,
	selectMinDistance: 5,
	droppable: true,
	dropAccept: "[data-roster-id]",
	dayHeaderContent: ({ date }) => <ColumnHeader column={columnOf(date)} />,
	eventContent: (arg) => <EventLabel arg={arg} />,
	dayHeaderDidMount: ({ el }) => {
		el.querySelector("[aria-label^='January']")?.removeAttribute("aria-label");
	},
	eventDidMount: ({ event, el, isMirror }) => {
		if (!event.id || isMirror) return;
		const startTime = event.startStr.slice(11, 16);
		const endTime = event.endStr.slice(11, 16);
		const details = `${formatTimeRange(startTime, endTime)} · ${hoursOf({ startTime, endTime })} h`;
		el.setAttribute("role", "button");
		el.setAttribute("aria-label", event.title + ", " + details);
		el.dataset.shiftId = event.id;
		el.dataset.shiftName = event.title;
		el.dataset.shiftDetails = details;
	},
};

export function ScheduleCalendar(props: Props) {
	const { label, columns, scrollTime, shiftEvents, backgroundEvents, onHold, onHover } = props;
	const calendar = useRef<FullCalendar>(null);
	const root = useRef<HTMLElement>(null);
	const [settledEvents, setSettledEvents] = useState(shiftEvents);

	const { cancelled, copying, pressed } = useCalendarGestures(root, calendar, onHold);

	if (!pressed && JSON.stringify(settledEvents) !== JSON.stringify(shiftEvents))
		setSettledEvents(shiftEvents);

	const live = useMemo(() => ({ ...props, copying }), [props, copying]);
	const latest = useRef(props);

	useLayoutEffect(() => {
		latest.current = props;
	});

	useEventSource(calendar, backgroundEvents);
	useEventSource(calendar, settledEvents);

	const [options] = useState<CalendarOptions>(() => {
		const shiftWith = (id: string) => latest.current.shifts.find((s) => s._id === id);

		function hold({ event }: { event: EventApi }) {
			latest.current.onHold?.(shiftWith(event.id)?.userId ?? null);
		}

		function edit({ event, revert }: { event: EventApi; revert: () => void }, copy: boolean) {
			const range = columnPlacement(event.start, event.end, columns);
			const shift = shiftWith(event.id);
			revert();

			if (!range || !shift || cancelled.current) return;
			const { column, startTime, endTime } = range;
			const owner = latest.current.ownerAt(column, shift);
			const placement = { dayOfWeek: latest.current.dayOf(column), startTime, endTime };

			if (owner) place(latest.current, owner, placement, copy ? undefined : shift);
		}

		return {
			...gridOptions,
			views: { columns: { type: "timeGrid", duration: { days: columns } } },
			scrollTime: scrollTime ?? "08:00",
			selectAllow: ({ start, end }) => Boolean(columnPlacement(start, end, columns)),
			dateClick: ({ date }) => {
				if (!cancelled.current)
					latest.current.onSlot(
						columnOf(date),
						QUARTER_HOURS.indexOf(date.toISOString().slice(11, 16)),
					);
			},
			select: ({ start, end, view }) => {
				view.calendar.unselect();
				const range = columnPlacement(start, end, columns);

				if (cancelled.current || !range) return;
				const { column, startTime, endTime } = range;
				latest.current.onDraw(column, {
					dayOfWeek: latest.current.dayOf(column),
					startTime,
					endTime,
				});
			},
			eventReceive: ({ event, draggedEl, revert }) => {
				const { start, end } = event;
				revert();

				const owner = latest.current.staff.find((s) => s._id === draggedEl.dataset.rosterId);

				if (!owner || !start || !end || cancelled.current) return;
				const closing = new Date(weekTime(columnOf(start), "21:00"));
				const range = columnPlacement(start, end > closing ? closing : end, columns);

				if (!range) return;
				const { column, startTime, endTime } = range;
				place(latest.current, owner, {
					dayOfWeek: latest.current.dayOf(column),
					startTime,
					endTime,
				});
			},
			eventClick: ({ event }) => {
				if (event.id) latest.current.onOpen(event.id);
			},
			eventDragStart: hold,
			eventResizeStart: hold,
			eventDrop: (arg) => edit(arg, arg.jsEvent.altKey),
			eventResize: (arg) => edit(arg, false),
		};
	});

	return (
		<section
			ref={root}
			aria-label={label}
			className="calendar-week min-h-0 min-w-0 flex-1 overflow-hidden rounded-lg border"
		>
			<LiveCalendar.Provider value={live}>
				<FullCalendar ref={calendar} {...options} />
			</LiveCalendar.Provider>
			<ShiftHint
				root={root}
				onShift={(id) => onHover?.(props.shifts.find((s) => s._id === id)?.userId ?? null)}
			/>
		</section>
	);
}

function useEventSource(calendar: React.RefObject<FullCalendar | null>, events: EventInput[]) {
	const shown = useRef<{ api: CalendarApi; source: EventSourceApi } | null>(null);

	useEffect(() => {
		let current = true;

		queueMicrotask(() => {
			const api = current ? calendar.current?.getApi() : undefined;

			api?.batchRendering(() => {
				if (shown.current?.api === api) shown.current.source.remove();
				shown.current = { api, source: api.addEventSource(events) };
			});
		});

		return () => {
			current = false;
		};
	}, [calendar, events]);
}

function useCalendarGestures(
	root: React.RefObject<HTMLElement | null>,
	calendar: React.RefObject<FullCalendar | null>,
	onHold?: (userId: string | null) => void,
) {
	const cancelled = useRef(false);
	const [copying, setCopying] = useState(false);
	const [pressed, setPressed] = useState(false);
	const report = useRef(onHold);

	useEffect(() => {
		report.current = onHold;
	}, [onHold]);

	useEffect(() => {
		const section = root.current;

		if (!section) return undefined;
		const editor = section.closest<HTMLElement>("[data-week-editor]") ?? section;
		const observer = new ResizeObserver(() => calendar.current?.getApi().updateSize());
		observer.observe(section);
		let holding = false;

		const draggable = new Draggable(editor, {
			itemSelector: "[data-roster-id]",
			minDistance: 5,
			longPressDelay: 0,
			eventData: () => ({ duration: { hours: 1 } }),
		});

		function begin(e: PointerEvent) {
			cancelled.current = false;
			holding = true;
			setPressed(true);
			setCopying(e.altKey);

			if (e.target instanceof Element)
				report.current?.(
					e.target.closest<HTMLElement>("[data-roster-id]")?.dataset.rosterId ?? null,
				);
		}

		function stop() {
			holding = false;
			report.current?.(null);
		}

		function release() {
			setTimeout(() => setPressed(false));
		}

		function modifier(e: KeyboardEvent) {
			if (e.key === "Alt" && holding) setCopying(e.type === "keydown");
		}

		function escape(e: KeyboardEvent) {
			if (e.key !== "Escape" || !holding) return;
			e.preventDefault();
			cancelled.current = true;
			document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
			calendar.current?.getApi().unselect();
			stop();
		}

		editor.addEventListener("pointerdown", begin);
		document.addEventListener("pointerup", stop);
		document.addEventListener("pointercancel", stop);
		window.addEventListener("mouseup", release);
		window.addEventListener("touchend", release);
		window.addEventListener("touchcancel", release);
		document.addEventListener("keydown", modifier);
		document.addEventListener("keyup", modifier);
		document.addEventListener("keydown", escape);

		return () => {
			draggable.destroy();
			observer.disconnect();
			editor.removeEventListener("pointerdown", begin);
			document.removeEventListener("pointerup", stop);
			document.removeEventListener("pointercancel", stop);
			window.removeEventListener("mouseup", release);
			window.removeEventListener("touchend", release);
			window.removeEventListener("touchcancel", release);
			document.removeEventListener("keydown", modifier);
			document.removeEventListener("keyup", modifier);
			document.removeEventListener("keydown", escape);
		};
	}, [root, calendar]);

	return { cancelled, copying, pressed };
}

function ColumnHeader({ column }: { column: number }) {
	return useContext(LiveCalendar)?.header(column);
}

function EventLabel({ arg: { event, isMirror } }: { arg: EventContentArg }) {
	const columns = useContext(LiveCalendar)?.columns ?? 0;

	const range =
		event.display === "background" ? null : columnPlacement(event.start, event.end, columns);

	if (!range) return event.title;

	return <ShiftBlock id={event.id} range={range} isMirror={isMirror} />;
}

function ShiftBlock({
	id,
	range: { column, startTime, endTime },
	isMirror,
}: {
	id: string;
	range: NonNullable<ReturnType<typeof columnPlacement>>;
	isMirror: boolean;
}) {
	const live = useContext(LiveCalendar);

	if (!live) return null;
	const placement = { dayOfWeek: live.dayOf(column), startTime, endTime };
	const shift = live.shifts.find((s) => s._id === id);
	const owner = live.ownerAt(column, shift);
	const name = owner?.name ?? "New shift";
	const highlighted = !isMirror && live.highlight === (owner?._id ?? "");

	return (
		<div
			data-highlighted={highlighted || undefined}
			className={`@container h-full overflow-hidden rounded-md text-foreground text-xs ${owner ? "border-l-[3px] " + owner.color : ""}`}
		>
			<ShiftText name={name} placement={placement} lane={live.lanes} />
			{(isMirror || live.lanes) && <div className="px-1">{hoursOf(placement)} h</div>}
			{isMirror && (
				<DragStatus
					name={name}
					placement={placement}
					owner={owner}
					shifts={live.shifts}
					replaced={live.copying ? undefined : shift?._id}
				/>
			)}
		</div>
	);
}

function ShiftText({
	name,
	placement,
	lane = false,
}: {
	name: string;
	placement: Placement;
	lane?: boolean;
}) {
	const time = formatTimeRange(placement.startTime, placement.endTime);

	if (lane) return <div className="px-1 font-semibold">{time}</div>;

	const initials = name
		.split(/\s+/)
		.slice(0, 2)
		.map((n) => n[0])
		.join("");

	return (
		<>
			<div className="truncate font-semibold text-center @[60px]:text-left @[60px]:px-1">
				<span className="@[60px]:hidden">{initials}</span>
				<span className="hidden @[60px]:inline">{name}</span>
			</div>
			<div className="hidden @[105px]:block px-1 text-[11px]">{time}</div>
		</>
	);
}

function DragStatus({
	name,
	placement,
	owner,
	shifts,
	replaced,
}: {
	name: string;
	placement: Placement;
	owner?: StaffMember | null;
	shifts: Shift[];
	replaced?: Shift["_id"];
}) {
	const total = owner
		? [weeklyHoursWith(shifts, owner._id, placement, replaced) + " h this week"]
		: [];

	return createPortal(
		<output className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg border bg-surface px-4 py-3 text-sm shadow-lg">
			{[
				name,
				formatTimeRange(placement.startTime, placement.endTime),
				hoursOf(placement) + " h",
				...total,
			].join(" · ")}
		</output>,
		document.body,
	);
}

function ShiftHint({
	root,
	onShift,
}: {
	root: React.RefObject<HTMLElement | null>;
	onShift?: (id: string | null) => void;
}) {
	const [hint, setHint] = useState<{
		name?: string;
		details?: string;
		x: number;
		y: number;
	} | null>(null);

	const report = useRef(onShift);

	useEffect(() => {
		report.current = onShift;
	}, [onShift]);

	useEffect(() => {
		const section = root.current;

		if (!section) return undefined;

		function show(target: EventTarget | null) {
			const shift =
				target instanceof Element ? target.closest<HTMLElement>("[data-shift-id]") : null;

			report.current?.(shift?.dataset.shiftId ?? null);

			if (!shift) {
				setHint(null);

				return;
			}

			const { left, width, top } = shift.getBoundingClientRect();
			setHint({
				name: shift.dataset.shiftName,
				details: shift.dataset.shiftDetails,
				x: Math.min(Math.max(left + width / 2, 120), window.innerWidth - 120),
				y: Math.max(top, 64),
			});
		}

		function over(e: PointerEvent) {
			if (e.pointerType === "mouse" && e.buttons === 0) show(e.target);
		}

		function focus(e: FocusEvent) {
			if (e.target instanceof Element && e.target.matches(":focus-visible")) show(e.target);
		}

		function hide() {
			show(null);
		}

		function conceal() {
			setHint(null);
		}

		section.addEventListener("pointerover", over);
		section.addEventListener("pointerleave", hide);
		section.addEventListener("focusin", focus);
		section.addEventListener("focusout", hide);
		section.addEventListener("pointerdown", conceal);
		section.addEventListener("scroll", conceal, true);

		return () => {
			section.removeEventListener("pointerover", over);
			section.removeEventListener("pointerleave", hide);
			section.removeEventListener("focusin", focus);
			section.removeEventListener("focusout", hide);
			section.removeEventListener("pointerdown", conceal);
			section.removeEventListener("scroll", conceal, true);
		};
	}, [root]);

	if (!hint) return null;

	return createPortal(
		<div
			role="tooltip"
			style={{ left: hint.x, top: hint.y - 6 }}
			className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-lg border bg-surface px-3 py-2 text-sm shadow-lg"
		>
			<strong>{hint.name}</strong>
			<div>{hint.details}</div>
		</div>,
		document.body,
	);
}
