"use client";

import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "convex/react";
import { differenceInCalendarDays, endOfMonth, format, parseISO } from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { StatusChip } from "@/components/status-chip";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { useNewYorkMinute } from "@/hooks/use-today-in-new-york";
import { formatTime } from "@/lib/date-utils";
import { calendarDays, clampDate, movePeriod, nextShiftDate, scheduleDay } from "@/lib/my-schedule";
import { cn } from "@/lib/utils";
import type { CoveredDate } from "@/lib/read-only-schedule";
import type { ReadOnlyShift } from "./read-only-schedule-calendar";

type Props = {
	preview?: boolean;
	linkedDate?: string;
	semester?: { startDate: string; endDate: string };
	shifts: ReadOnlyShift[];
	holidays: { date: string; name: string; isSubstitution: boolean }[];
	coverage: CoveredDate[];
	published: boolean;
	needsCover: Set<string>;
	onShiftClick: (shift: ReadOnlyShift, date: string) => void;
};

function DateStrip({
	days,
	selected,
	today,
	month,
	select,
	changeMonth,
	previous,
	next,
}: {
	days: ReturnType<typeof calendarDays>;
	selected: string;
	today: string;
	month: boolean;
	select: (date: string) => void;
	changeMonth: (open: boolean) => void;
	previous: string | null;
	next: string | null;
}) {
	const origin = useRef({ x: 0, y: 0 });
	const drag = useRef(0);
	const period = month ? "month" : "week";

	return (
		<div>
			<div className="flex items-center justify-between">
				<Button variant="ghost" className="gap-1 px-1 font-semibold has-[>svg]:px-1 sm:text-base"
					aria-expanded={month} onClick={() => changeMonth(!month)}>
					{format(parseISO(selected), "MMMM yyyy")}
					<ChevronDown className={month ? "rotate-180" : ""} />
				</Button>
				<div className="flex">
					<Button variant="ghost" className="text-primary" onClick={() => select(today)}>
						Today
					</Button>
					<Button
						variant="ghost"
						size="icon"
						aria-label={"Previous " + period}
						disabled={!previous}
						onClick={() => previous && select(previous)}
					>
						<ChevronLeft />
					</Button>
					<Button
						variant="ghost"
						size="icon"
						aria-label={"Next " + period}
						disabled={!next}
						onClick={() => next && select(next)}
					>
						<ChevronRight />
					</Button>
				</div>
			</div>
			<div className="grid grid-cols-7 text-center text-xs text-muted-foreground" aria-hidden>
				{["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((name) => (
					<span key={name}>{name}</span>
				))}
			</div>
			<fieldset
				aria-label={month ? "Month days" : "Week days"}
				className="grid touch-pan-y grid-cols-7"
				onTouchStart={(e) => {
					const touch = e.touches[0];
					origin.current = { x: touch.clientX, y: touch.clientY };
				}}
				onTouchEnd={(e) => {
					const touch = e.changedTouches[0];
					const dx = touch.clientX - origin.current.x;

					if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(touch.clientY - origin.current.y))
						return;
					const target = dx < 0 ? next : previous;

					if (target) select(target);
				}}
			>
				{days.map((day) => (
					<button
						type="button"
						key={day.date}
						disabled={day.disabled}
						aria-current={day.date === today ? "date" : undefined}
						aria-pressed={day.date === selected}
						aria-label={[
							day.name,
							day.label,
							day.working ? "Working" : "",
							day.pending ? "Pending request" : "",
						]
							.filter(Boolean)
							.join(", ")}
						className={cn(
							"flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md text-sm font-medium disabled:opacity-40",
							day.outside && "text-muted-foreground",
						)}
						onClick={() => {
							select(day.date);
							changeMonth(false);
						}}
					>
						<span
							className={cn(
								"flex size-8 items-center justify-center rounded-full",
								day.date === today && "text-primary ring-1 ring-primary",
								day.date === selected && "bg-primary text-on-accent",
							)}
						>
							{day.day}
						</span>
						<span className="flex h-1 gap-0.5">
							{day.working && <span className="size-1 rounded-full bg-ok" />}
							{day.pending && <span className="size-1 rounded-full bg-warn" />}
							{day.label && <span className="size-1 rounded-full bg-muted-foreground" />}
						</span>
					</button>
				))}
			</fieldset>
			<div className="mt-1 flex flex-wrap justify-center gap-x-4 text-xs text-muted-foreground">
				<span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-ok" />Scheduled</span>
				<span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-warn" />Pending</span>
				{days.some((day) => day.label) && <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-muted-foreground" />Holiday</span>}
			</div>
			<button
				type="button"
				className="mx-auto -my-2 flex h-11 w-28 touch-none items-center justify-center"
				aria-label={month ? "Collapse month" : "Expand month"}
				aria-expanded={month}
				onPointerDown={(e) => {
					drag.current = e.clientY;
					e.currentTarget.setPointerCapture(e.pointerId);
				}}
				onPointerUp={(e) => {
					const delta = e.clientY - drag.current;

					if (Math.abs(delta) > 15) changeMonth(delta > 0);
				}}
				onClick={(e) => {
					if (!e.detail || Math.abs(e.clientY - drag.current) <= 15) changeMonth(!month);
				}}
			>
				<span className="h-1 w-10 rounded-full bg-muted-foreground/50" />
			</button>
			{days
				.filter((day) => day.label.length > 0 && !day.disabled && !day.outside)
				.map((day) => (
					<p
						key={day.date}
						className="mb-2 rounded-md bg-accent-soft p-2 text-xs font-medium text-primary"
					>
						{format(parseISO(day.date), "MMM d")} · {day.label}
					</p>
				))}
		</div>
	);
}

function Hours({ startTime, endTime }: { startTime: string; endTime: string }) {
	return (
		<span className="flex w-20 shrink-0 flex-col pt-3 text-right text-xs font-medium tabular-nums">
			{formatTime(startTime)}
			<span className="mt-1 text-muted-foreground">{formatTime(endTime)}</span>
		</span>
	);
}

export function ScheduleAgenda({
	semester,
	shifts,
	holidays,
	coverage,
	needsCover,
	published,
	preview = false,
	linkedDate,
	onShiftClick,
}: Props) {
	const now = useNewYorkMinute();
	const today = now.slice(0, 10);
	const [focus, setFocus] = useState(linkedDate);
	const [month, setMonth] = useState(false);
	const [everyone, setEveryone] = useState(false);
	const selected = clampDate(focus ?? today, semester);
	const date = parseISO(selected);
	const daysAhead = differenceInCalendarDays(endOfMonth(date), parseISO(today)) + 8;

	const work = useQuery(
		api.upcomingWork.getMyUpcomingWork,
		preview
			? "skip"
			: {
					days: Math.min(366, Math.max(1, daysAhead)),
					refreshDate: today,
				},
	);

	const events = work?.items.filter((item) => item.eventId) ?? [];
	const source = { semester, shifts, holidays, events, everyone, coverage };
	const days = calendarDays(selected, month, source);
	const rows = scheduleDay(selected, source, now);
	const empty = rows.every((row) => row.kind === "now");
	const upcoming = empty && !everyone ? nextShiftDate(selected < today ? today : selected, source) : null;

	return (
		<div className="space-y-3">
			{!published && (
				<div className="rounded-xl border bg-surface p-4">
					<CalendarDays aria-hidden className="mb-2 text-primary" />
					<h2 className="font-semibold">No schedule published</h2>
					<p className="text-sm text-muted-foreground">
						Shifts will appear when the schedule is published. You can still check your events.
					</p>
				</div>
			)}
			<div className="flex gap-1 rounded-xl bg-muted p-1">
				{["Mine", "Everyone"].map((label) => (
					<Button
						key={label}
						className="flex-1"
						aria-pressed={everyone === (label === "Everyone")}
						variant={everyone === (label === "Everyone") ? "default" : "ghost"}
						onClick={() => setEveryone(label === "Everyone")}
					>
						{label}
					</Button>
				))}
			</div>
			<DateStrip
				days={days}
				month={month}
				selected={selected}
				today={today}
				select={setFocus}
				changeMonth={setMonth}
				previous={movePeriod(selected, -1, month, semester)}
				next={movePeriod(selected, 1, month, semester)}
			/>
			<section aria-label="Agenda" className="space-y-3">
				<h2 className="text-xl font-semibold tracking-tight">{format(date, "EEEE, MMMM d")}</h2>
				{rows.map((row) => {
					if (row.kind === "now")
						return (
							<div key="now" className="flex items-center gap-2 text-xs font-semibold text-primary">
								<span>Now · {formatTime(row.startTime)}</span>
								<span className="h-px grow bg-primary" />
							</div>
						);

					if (row.kind === "shift") {
						const shift = row.shift;
						const needed = needsCover.has(`${shift._id}|${selected}`);

						return (
							<button
								type="button"
								key={shift._id}
								className="flex w-full gap-3 text-left"
								onClick={() => onShiftClick({ ...shift, dayOfWeek: date.getDay() - 1 }, selected)}
							>
								<Hours {...shift} />
								<span
									className={cn(
										"min-w-0 grow rounded-xl border border-l-4 bg-surface p-3",
										shift.isCurrentUser ? "border-l-primary" : "border-l-muted-foreground",
										needed && "border-dashed border-warn",
									)}
								>
									<strong className="block break-words font-semibold">
										{shift.isCurrentUser ? "Your shift" : shift.userName}
									</strong>
									<span className="text-sm text-muted-foreground">Newbury Center</span>
									{needed && <span className="mt-1 block text-sm font-semibold text-warn">Needs cover</span>}
								</span>
							</button>
						);
					}

					const event = row.event;

					return (
						<Link
							key={event.eventId + event.startTime}
							href={{ pathname: "/student/events", query: { event: event.eventId } }}
							className="flex gap-3"
						>
							<Hours {...event} />
							<div
								className={cn(
									"min-w-0 grow space-y-1 rounded-xl border border-l-4 bg-surface p-3 [overflow-wrap:anywhere]",
									event.status === "PENDING" ? "border-l-warn" : "border-l-ok",
								)}
							>
								<h3 className="font-semibold">{event.title}</h3>
								<p className="text-sm text-muted-foreground">{event.location}</p>
								<StatusChip status={event.status} />
							</div>
						</Link>
					);
				})}
				{!work && <AgendaSkeleton hasShifts={!empty} />}
				{work && empty && (
					<div className="rounded-xl border bg-surface px-4 py-2 text-sm text-muted-foreground">
						<p>No shifts or events for this day.</p>
						{upcoming && (
							<Button variant="link" className="px-0" onClick={() => { setFocus(upcoming); setMonth(false); }}>
								Next shift · {format(parseISO(upcoming), "EEE, MMM d")}
							</Button>
						)}
					</div>
				)}
			</section>
		</div>
	);
}

function AgendaSkeleton({ hasShifts }: { hasShifts: boolean }) {
	if (!hasShifts)
		return (
			<LoadingRegion>
				<div className="rounded-xl border bg-surface p-4">
					<Skeleton className="h-5 w-2/3" />
				</div>
			</LoadingRegion>
		);

	return (
		<LoadingRegion className="flex gap-3">
			<div className="flex w-20 shrink-0 flex-col items-end gap-1 pt-3">
				<Skeleton className="h-4 w-14" />
				<Skeleton className="h-4 w-14" />
			</div>
			<div className="min-w-0 grow space-y-1 rounded-xl border border-l-4 bg-surface p-3">
				<Skeleton className="h-6 w-2/3" />
				<Skeleton className="h-5 w-1/2" />
				<Skeleton className="h-6 w-24" />
			</div>
		</LoadingRegion>
	);
}
