"use client";

import {
	ChevronLeft,
	ChevronRight,
	Maximize2,
	Minimize2,
	Users,
} from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { groupBy } from "@/lib/group-by";
import { usePhone } from "@/hooks/use-phone";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Id } from "@/convex/_generated/dataModel";
import {
	eventWeekDates,
	formatCalendarDate,
	mondayOffset,
	moveEventDay,
} from "@/lib/event-calendar";
import type { Event } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatTime, formatTimeRange, parseLocalDate } from "@/lib/date-utils";
import { dateInNewYork } from "@/lib/read-only-schedule";

interface EventCalendarProps {
	loading?: boolean;
	loadingPast?: boolean;
	onDateChange?: (date: Date) => void;
	events: Event[];
	onEventClick: (event: Event) => void;
	getPendingCount?: (eventId: Id<"events">) => number;
	isEnlarged?: boolean;
	onEnlargeToggle?: (enlarged: boolean) => void;
	view: "month" | "week";
	onViewChange: (view: "month" | "week") => void;
}


const monthNames = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function EventCalendar({
	loading = false,
	loadingPast = false,
	onDateChange,
	events,
	onEventClick,
	getPendingCount,
	isEnlarged = false,
	onEnlargeToggle,
	view: desktopView,
	onViewChange,
}: EventCalendarProps) {
	const [today] = useState(() => dateInNewYork());
	const [currentDate, setCurrentDate] = useState(() => parseLocalDate(today));
	const [mobileView, setMobileView] = useState<"day" | "week">("day");

	const year = currentDate.getFullYear();
	const month = currentDate.getMonth();
	const weekDays = eventWeekDates(currentDate);

	const phone = usePhone();
	const byDate = useMemo(() => groupBy(events, (event) => event.date), [events]);
	const onDate = (date: Date) => byDate.get(formatCalendarDate(date)) ?? [];


	function visibleIds() {
		if (!isEnlarged && !(phone && mobileView === "day")) return [];

		if (phone && mobileView === "day") return onDate(currentDate).map((event) => event._id);

		if (phone || desktopView === "week") return weekDays.flatMap(onDate).map((event) => event._id);
		const prefix = formatCalendarDate(currentDate).slice(0, 7);

		return events.flatMap((event) => event.date.startsWith(prefix) ? [event._id] : []);
	}

	const eventIds = visibleIds();
	const names = useQuery(api.signups.calendarNames, eventIds.length ? { eventIds } : "skip");

	const moveTo = (date: Date) => {
		setCurrentDate(date);
		onDateChange?.(date);
	};

	const moveMonth = (amount: number) =>
		moveTo(new Date(year, month + amount, 1));

	const moveWeek = (amount: number) =>
		moveTo(moveEventDay(currentDate, amount * 7));

	const isToday = (date: Date) => formatCalendarDate(date) === today;

	const renderEvent = (event: Event, detailed = false) => (
		<EventCard
			key={event._id}
			event={event}
			detailed={detailed}
			studentNames={names?.[event._id]}
			pendingCount={getPendingCount?.(event._id) ?? 0}
			onClick={() => onEventClick(event)}
		/>
	);

	const renderMonthView = () => {
		const firstDay = new Date(year, month, 1);
		const daysInMonth = new Date(year, month + 1, 0).getDate();

		const cells = Array.from({ length: mondayOffset(firstDay) }, (_, index) => (
			<div key={`empty-${index}`} className="min-h-28 p-2" />
		));

		for (let day = 1; day <= daysInMonth; day++) {
			const date = new Date(year, month, day);
			cells.push(
				<div
					key={day}
					className={cn(
						"min-h-28 border p-2 transition-colors hover:bg-muted/50",
						isToday(date) && "border-primary/30 bg-primary/5",
					)}
				>
					<div
						className={cn(
							"mb-1 text-sm font-medium",
							isToday(date) && "text-primary",
						)}
					>
						{day}
					</div>
					<div className="space-y-1">
						{onDate(date).map((event) =>
							renderEvent(event, isEnlarged),
						)}
					</div>
				</div>,
			);
		}

		return (
			<div className="grid grid-cols-7 overflow-hidden rounded-lg border">
				{dayNames.map((day) => (
					<div
						key={day}
						className="border-b bg-muted p-2 text-center text-sm font-medium"
					>
						{day}
					</div>
				))}
				{cells}
			</div>
		);
	};

	const renderWeekView = () => (
		<div className="min-w-[840px]">
			<div className="grid grid-cols-7 overflow-hidden rounded-lg border">
				{weekDays.map((date) => (
					<div
						key={`header-${formatCalendarDate(date)}`}
						className="border-b bg-muted p-2 text-center"
					>
						<div className="text-sm font-medium">{dayNames[mondayOffset(date)]}</div>
						<div className="text-xs text-muted-foreground">
							{monthNames[date.getMonth()].slice(0, 3)} {date.getDate()}
						</div>
					</div>
				))}
				{weekDays.map((date) => (
					<div
						key={`day-${formatCalendarDate(date)}`}
						className={cn(
							"min-h-[600px] border-r p-2 transition-colors last:border-r-0 hover:bg-muted/50",
							isToday(date) && "border-primary/30 bg-primary/5",
						)}
					>
						<div className="space-y-1">
							{onDate(date).map((event) =>
								renderEvent(event, isEnlarged),
							)}
						</div>
					</div>
				))}
			</div>
		</div>
	);

	const renderDayView = () => {
		const dayEvents = onDate(currentDate);

		return (
			<div className="min-h-80 rounded-lg border p-3">
				<div className="space-y-2">
					{dayEvents.map((event) => renderEvent(event, true))}
					{loading || loadingPast ? (
						<p className="py-12 text-center text-sm text-muted-foreground">Loading events…</p>
					) : dayEvents.length === 0 && (
						<p className="py-12 text-center text-sm text-muted-foreground">
							No events scheduled
						</p>
					)}
				</div>
			</div>
		);
	};

	const weekTitle = () => {
		const weekStart = weekDays[0];
		const weekEnd = weekDays[6];

		return weekStart.getMonth() === weekEnd.getMonth()
			? `${monthNames[weekStart.getMonth()]} ${weekStart.getDate()}–${weekEnd.getDate()}, ${weekStart.getFullYear()}`
			: `${monthNames[weekStart.getMonth()]} ${weekStart.getDate()} – ${monthNames[weekEnd.getMonth()]} ${weekEnd.getDate()}, ${weekEnd.getFullYear()}`;
	};

	const desktopTitle =
		desktopView === "month" ? `${monthNames[month]} ${year}` : weekTitle();

	const mobileTitle =
		mobileView === "day"
			? currentDate.toLocaleDateString("en-US", {
					weekday: "long",
					month: "long",
					day: "numeric",
				})
			: weekTitle();

	const pastStatus = loadingPast && (
		<output className="text-sm text-muted-foreground">Loading events…</output>
	);

	return (
		<Card className="p-3 sm:p-4">
			{!phone && <Tabs className="hidden md:block gap-0"
				value={desktopView}
				onValueChange={(value) => {
					if (value === "month" || value === "week") onViewChange(value);
				}}
			>
				<div className="mb-4 flex items-center justify-between gap-3">
					<div className="flex flex-wrap items-baseline gap-x-3">
						<h2 className="text-xl font-semibold">{desktopTitle}</h2>
						{pastStatus}
					</div>
					<div className="flex items-center gap-2">
						<TabsList aria-label="Calendar view">
							<TabsTrigger value="month">Month</TabsTrigger>
							<TabsTrigger value="week">Week</TabsTrigger>
						</TabsList>
						{onEnlargeToggle && (
							<Button
								variant="outline"
								size="icon"
								onClick={() => onEnlargeToggle(!isEnlarged)}
								aria-label={
									isEnlarged ? "Minimize calendar" : "Enlarge calendar"
								}
							>
								{isEnlarged ? (
									<Minimize2 className="h-4 w-4" />
								) : (
									<Maximize2 className="h-4 w-4" />
								)}
							</Button>
						)}
						<CalendarNavigation
							onPrevious={() =>
								desktopView === "month" ? moveMonth(-1) : moveWeek(-1)
							}
							onNext={() =>
								desktopView === "month" ? moveMonth(1) : moveWeek(1)
							}
							period={desktopView}
						/>
					</div>
				</div>
				<TabsContent value="month">{renderMonthView()}</TabsContent>
				<TabsContent value="week">
					<section
						className="overflow-x-auto"
						aria-label="Weekly events calendar"
						tabIndex={0}
					>
						{renderWeekView()}
					</section>
				</TabsContent>
			</Tabs>}

			{phone && <Tabs className="md:hidden gap-0"
				value={mobileView}
				onValueChange={(value) => {
					if (value === "day" || value === "week") setMobileView(value);
				}}
			>
				<div className="mb-4 space-y-3">
					<div className="flex items-center justify-between gap-2">
						<TabsList aria-label="Calendar view">
							<TabsTrigger value="day">Day</TabsTrigger>
							<TabsTrigger value="week">Week</TabsTrigger>
						</TabsList>
						<CalendarNavigation
							onPrevious={() =>
								moveTo(
									moveEventDay(currentDate, mobileView === "day" ? -1 : -7),
								)
							}
							onNext={() =>
								moveTo(
									moveEventDay(currentDate, mobileView === "day" ? 1 : 7),
								)
							}
							period={mobileView}
						/>
					</div>
					<div className="flex flex-wrap items-baseline gap-x-3">
						<h2 className="text-xl font-semibold">{mobileTitle}</h2>
						{mobileView === "week" && pastStatus}
					</div>
				</div>
				<TabsContent value="day">{renderDayView()}</TabsContent>
				<TabsContent value="week">
					<section
						className="overflow-x-auto"
						aria-label="Weekly events calendar"
						tabIndex={0}
					>
						{renderWeekView()}
					</section>
				</TabsContent>
			</Tabs>}
		</Card>
	);
}

function CalendarNavigation({
	onPrevious,
	onNext,
	period,
}: {
	onPrevious: () => void;
	onNext: () => void;
	period: "day" | "week" | "month";
}) {
	return (
		<div className="flex gap-2">
			<Button
				variant="outline"
				size="icon"
				onClick={onPrevious}
				aria-label={`Previous ${period}`}
			>
				<ChevronLeft className="h-4 w-4" />
			</Button>
			<Button
				variant="outline"
				size="icon"
				onClick={onNext}
				aria-label={`Next ${period}`}
			>
				<ChevronRight className="h-4 w-4" />
			</Button>
		</div>
	);
}

function EventCard({
	event,
	detailed,
	studentNames,
	pendingCount,
	onClick,
}: {
	event: Event;
	detailed: boolean;
	studentNames?: string;
	pendingCount: number;
	onClick: () => void;
}) {
	const filledSpots = event.spotsTotal - event.spotsAvailable;

	return (
		<button
			type="button"
			onClick={onClick}
			className="relative w-full rounded-md border bg-card px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
		>
			<div className="flex items-center justify-between gap-2">
				<div className="min-w-0 flex-1 truncate font-medium">
					{event.title}
					<span className="sr-only">
						{`from ${formatTime(event.startTime)} to ${formatTime(event.endTime)}, `}
					</span>
				</div>
				<div className="flex shrink-0 items-center gap-1 text-muted-foreground">
					<Users aria-hidden="true" className="h-3 w-3" />
					<span>
						{filledSpots}/{event.spotsTotal}
						<span className="sr-only">{" spots filled"}</span>
					</span>
					{pendingCount > 0 && (
						<Badge
							variant="secondary"
							className="bg-warn-soft px-1 py-0 text-xs text-warn"
						>
							{pendingCount}
							<span className="sr-only">{" pending"}</span>
						</Badge>
					)}
				</div>
			</div>
			{detailed && (
				<>
					<div className="mt-1 truncate text-muted-foreground">
						{formatTimeRange(event.startTime, event.endTime)} · {event.location}
					</div>
					{studentNames && (
						<div className="truncate text-muted-foreground">{studentNames}</div>
					)}
				</>
			)}
		</button>
	);
}
