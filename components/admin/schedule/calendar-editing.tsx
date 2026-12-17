import type FullCalendar from "@fullcalendar/react";
import timeGrid from "@fullcalendar/timegrid";
import interaction, { Draggable } from "@fullcalendar/interaction";
import type { CalendarOptions, EventContentArg } from "@fullcalendar/core";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { shiftSheetPreview } from "@/lib/people-view";
import { minutesOf } from "@/lib/coverage";
import { formatTime, formatTimeRange } from "@/lib/date-utils";
import type { SemesterDates } from "@/lib/schedule-conflict-utils";
import type { StaffMember, Shift } from "@/lib/types";
import "./calendar-week.css";

export const hour = { hours: 1 };

export interface Draft {
	shifts: Shift[];
	semester: { name: string; dates?: SemesterDates };
	onChange: (shifts: Shift[]) => void;
}

export interface Placement {
	dayOfWeek: number;
	startTime: string;
	endTime: string;
}

export const gridOptions: CalendarOptions = {
	plugins: [timeGrid, interaction],
	timeZone: "UTC",
	firstDay: 1,
	headerToolbar: false,
	allDaySlot: false,
	height: "100%",
	nowIndicator: false,
	slotMinTime: "08:00",
	slotMaxTime: "21:00",
	slotDuration: { minutes: 30 },
	snapDuration: { minutes: 15 },
	slotLabelInterval: hour,
	slotLabelContent: (arg) => formatTime(arg.date.toISOString().slice(11, 16)),
	slotEventOverlap: false,
	editable: true,
	eventResizableFromStart: true,
	eventDurationEditable: true,
	eventMinHeight: 16,
	selectable: true,
	selectMirror: true,
	selectMinDistance: 5,
	eventDidMount: ({ event, el }) => {
		if (!event.id) return;
		el.setAttribute("role", "button");
		el.tabIndex = 0;
		el.setAttribute(
			"aria-label",
			event.title +
				", " +
				formatTimeRange(event.startStr.slice(11, 16), event.endStr.slice(11, 16)),
		);
	},
};

export function useCalendarGestures(
	root: React.RefObject<HTMLElement | null>,
	calendar: React.RefObject<FullCalendar | null>,
) {
	const cancelled = useRef(false);
	const [active, setActive] = useState<string | null>(null);
	useEffect(() => {
		const section = root.current;

		if (!section) return undefined;
		const editor = section.closest<HTMLElement>("[data-week-editor]") ?? section;
		const observer = new ResizeObserver(() => calendar.current?.getApi().updateSize());
		observer.observe(section);

		const draggable = new Draggable(editor, {
			itemSelector: "[data-roster-id]",
			minDistance: 5,
			longPressDelay: 200,
			eventData: (el) => ({
				title: el.textContent ?? "",
				duration: hour,
				create: false,
			}),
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

export function place(
	{ shifts, onChange, semester }: Draft,
	member: StaffMember,
	range: Placement,
	original?: Shift,
) {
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
	const owner = { userName: member.name, color: member.color };

	if (original) {
		onChange(shifts.map((s) => (s._id === original._id ? { ...s, ...shift, ...owner } : s)));

		return;
	}

	onChange([
		...shifts,
		{
			...shift,
			...owner,
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			_id: ("temp-" + crypto.randomUUID()) as Shift["_id"],
			zIndex: shifts.length + 1,
		},
	]);
}

export function ShiftLabel({
	arg: { event, isMirror },
	color,
	startTime,
	endTime,
	lane = false,
}: {
	arg: EventContentArg;
	color?: string;
	startTime: string;
	endTime: string;
	lane?: boolean;
}) {
	const time = formatTimeRange(startTime, endTime);
	const hours = (minutesOf(endTime) - minutesOf(startTime)) / 60;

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
			{lane ? (
				<div className="px-1 font-semibold">{time}</div>
			) : (
				<>
					<div className="truncate font-semibold text-center @[60px]:text-left @[60px]:px-1">
						<span className="@[60px]:hidden">{initials}</span>
						<span className="hidden @[60px]:inline">{event.title}</span>
					</div>
					<div className="hidden @[105px]:block px-1 text-[11px]">{time}</div>
				</>
			)}
			{(isMirror || lane) && <div className="px-1">{hours} h</div>}
		</div>
	);
}
