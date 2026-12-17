"use client";

import { useEffect, useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Id } from "@/convex/_generated/dataModel";
import { minutesOf } from "@/lib/coverage";
import { formatTime, formatTimeRange } from "@/lib/date-utils";
import { WEEKDAYS, QUARTER_HOURS, shiftSheetPreview } from "@/lib/people-view";
import { blockedRangesByWeekday, type SemesterDates } from "@/lib/schedule-conflict-utils";
import { tapToPlace } from "@/lib/schedule-interaction";
import { GRID_END_HOUR, GRID_START_HOUR, getShiftPosition } from "@/lib/schedule-utils";
import type { Shift, StaffMember } from "@/lib/types";
import { cn } from "@/lib/utils";

const HOUR_PX = 56;

const LONG_PRESS_MS = 500;

const HOURS = Array.from(
	{ length: GRID_END_HOUR - GRID_START_HOUR },
	(_, index) => GRID_START_HOUR + index,
);

export function DayLanes({
	day,
	onDayChange,
	staffMembers,
	shifts,
	semester,
	newShiftId,
	onChange,
	onOpenShift,
	onAddShift,
	focus,
}: {
	day: number;
	onDayChange: (day: number) => void;
	staffMembers: StaffMember[];
	shifts: Shift[];
	semester: { name: string; dates?: SemesterDates };
	newShiftId: () => Id<"staffShifts">;
	onChange: (shifts: Shift[]) => void;
	onOpenShift: (shift: Shift) => void;
	onAddShift: (staffMember: StaffMember) => void;
	focus?: { day: number; time: string; note: string } | null;
}) {
	const [placingId, setPlacingId] = useState<string | null>(null);
	const [moving, setMoving] = useState<Shift | null>(null);
	const [message, setMessage] = useState(focus?.note ?? "");

	const focusTop = focus ? ((minutesOf(focus.time) - GRID_START_HOUR * 60) / 60) * HOUR_PX : 0;

	const lanesBox = useRef<HTMLDivElement>(null);

	const scrollToFocus = useCallback(
		(root: HTMLDivElement | null) => {
			if (!root || !focus) return;

			root.scrollIntoView({ block: "start" });

			if (lanesBox.current) lanesBox.current.scrollTop = focusTop;
		},
		[focus, focusTop],
	);

	const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const longPressed = useRef(false);

	const activeId = moving?.userId ?? placingId;
	const active = staffMembers.find((member) => member._id === activeId) ?? null;

	let hint = "Pick a student, then tap a time in their lane";

	if (moving) {
		hint = `Tap a time in ${moving.userName}'s lane to move the ${formatTime(moving.startTime)} shift`;
	} else if (active) {
		hint = `Tap a time in ${active.name}'s lane to place an hour`;
	}

	useEffect(() => {
		function cancel(event: KeyboardEvent) {
			if (
				event.key !== "Escape" ||
				(!placingId && !moving) ||
				document.querySelector('[role="dialog"]')
			)
				return;
			event.preventDefault();
			setMoving(null);
			setPlacingId(null);
			setMessage("");
		}

		document.addEventListener("keydown", cancel);

		return () => document.removeEventListener("keydown", cancel);
	}, [placingId, moving]);

	const pick = (member: StaffMember) => {
		setMoving(null);
		setPlacingId(placingId === member._id ? null : member._id);
		setMessage("");
	};

	const tapLane = (member: StaffMember, event: React.MouseEvent<HTMLButtonElement>) => {
		if (event.detail === 0) {
			onAddShift(member);

			return;
		}

		const box = event.currentTarget.getBoundingClientRect();

		const outcome = tapToPlace({
			staffMember: member,
			dayOfWeek: day,
			percentY: ((event.clientY - box.top) / box.height) * 100,
			moving,
			context: {
				shifts,
				semesterDates: semester.dates,
				newShiftId: newShiftId(),
			},
		});

		if (outcome.kind === "refused") {
			setMessage(outcome.reason);
		} else if (outcome.kind === "changed") {
			onChange(outcome.shifts);
			setMessage(moving ? `Moved ${member.name}'s shift` : `Placed a shift for ${member.name}`);
			setMoving(null);
		}
	};

	const startPress = (shift: Shift) => {
		longPressed.current = false;
		pressTimer.current = setTimeout(() => {
			longPressed.current = true;
			setPlacingId(null);
			setMoving(shift);
			setMessage("");
		}, LONG_PRESS_MS);
	};

	const endPress = () => {
		if (pressTimer.current) clearTimeout(pressTimer.current);
	};

	return (
		<div ref={scrollToFocus} className="scroll-mt-36 space-y-4">
			<DayPicker day={day} onDayChange={onDayChange} />

			{focus && (
				<AvailableStaff
					time={focus.time}
					day={day}
					shifts={shifts}
					staff={staffMembers}
					semester={semester}
					pick={pick}
				/>
			)}
			<fieldset
				aria-label="Staff tray"
				className="-mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 pb-1"
			>
				{staffMembers.map((member) => (
					<button
						key={member._id}
						type="button"
						aria-pressed={placingId === member._id}
						onClick={() => pick(member)}
						className={cn(
							"min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium",
							member.color,
							placingId === member._id &&
								"ring-2 ring-primary ring-offset-2 ring-offset-background",
						)}
					>
						{member.name}
					</button>
				))}
			</fieldset>

			<div className="flex min-h-11 items-center justify-between gap-3 rounded-lg bg-muted/60 px-3 text-sm">
				<output className="py-2">{message || hint}</output>
				{moving && (
					<Button variant="ghost" className="min-h-11 shrink-0" onClick={() => setMoving(null)}>
						Cancel
					</Button>
				)}
			</div>

			<div ref={lanesBox} className="-mx-4 flex max-h-[60dvh] overflow-auto px-4">
				<div className="sticky left-0 z-10 w-12 shrink-0 bg-card pt-8" aria-hidden>
					{HOURS.map((hour) => (
						<div
							key={hour}
							style={{ height: HOUR_PX }}
							className="-translate-y-2 text-xs text-muted-foreground"
						>
							{formatTime(`${String(hour).padStart(2, "0")}:00`).replace(":00", "")}
						</div>
					))}
				</div>
				{staffMembers.map((member) => {
					const classes = blockedRangesByWeekday(member, semester)[day].filter(
						(range) => range.source === "class",
					);

					const laneShifts = shifts.filter(
						(shift) => shift.userId === member._id && shift.dayOfWeek === day,
					);

					const isActive = member._id === activeId;

					return (
						<section
							key={member._id}
							aria-label={`${member.name}'s lane`}
							className="w-24 shrink-0 border-l md:min-w-36 md:grow"
						>
							<h3 className="sticky top-0 z-[5] h-8 truncate bg-card px-1 text-center text-xs font-semibold leading-8">
								{member.name}
							</h3>
							<div
								className={cn("relative", isActive && "bg-accent-soft/60")}
								style={{ height: HOUR_PX * HOURS.length }}
							>
								{HOURS.map((hour, index) => (
									<div
										key={hour}
										className="absolute inset-x-0 border-t border-dashed border-border"
										style={{ top: index * HOUR_PX }}
										aria-hidden
									/>
								))}
								{focus?.day === day && (
									<div
										className="absolute inset-x-0 bg-primary/10 ring-1 ring-inset ring-primary/40"
										style={{ top: focusTop, height: HOUR_PX / 2 }}
										aria-hidden
									/>
								)}
								{classes.map((range) => (
									<div
										key={range.startTime}
										className="absolute inset-x-0 bg-[repeating-linear-gradient(135deg,var(--line)_0_6px,transparent_6px_12px)]"
										style={getShiftPosition(range.startTime, range.endTime)}
										aria-hidden
									/>
								))}
								<button
									type="button"
									aria-label={`Place a shift in ${member.name}'s lane on ${WEEKDAYS[day]}`}
									disabled={!isActive}
									onClick={(event) => tapLane(member, event)}
									className="absolute inset-0 disabled:cursor-default"
								/>
								{laneShifts.map((shift) => (
									<button
										key={shift._id}
										type="button"
										onPointerDown={() => startPress(shift)}
										onPointerUp={endPress}
										onPointerLeave={endPress}
										onContextMenu={(event) => event.preventDefault()}
										onClick={() => {
											if (!longPressed.current) onOpenShift(shift);
										}}
										className={cn(
											"absolute inset-x-1 select-none overflow-hidden rounded-md border px-1 text-left text-xs [-webkit-touch-callout:none]",
											shift.color,
											moving?._id === shift._id && "opacity-50 ring-2 ring-primary",
										)}
										style={getShiftPosition(shift.startTime, shift.endTime)}
									>
										{formatTimeRange(shift.startTime, shift.endTime)}
									</button>
								))}
							</div>
						</section>
					);
				})}
			</div>
		</div>
	);
}

export function DayPicker({
	day,
	onDayChange,
}: {
	day: number;
	onDayChange: (day: number) => void;
}) {
	return (
		<fieldset aria-label="Day" className="grid grid-cols-5 gap-1 rounded-lg bg-muted p-1">
			{WEEKDAYS.map((name, index) => (
				<button
					key={name}
					type="button"
					aria-pressed={day === index}
					onClick={() => onDayChange(index)}
					className={cn(
						"min-h-11 rounded-md text-sm font-medium",
						day === index ? "bg-surface shadow-sm" : "text-muted-foreground",
					)}
				>
					{name}
				</button>
			))}
		</fieldset>
	);
}

export function AvailableStaff({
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
		<div className="hidden md:flex flex-wrap items-center gap-2 text-sm">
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
