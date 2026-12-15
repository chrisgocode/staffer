"use client";

import { LoadingRegion } from "@/components/ui/skeleton";
import { useQuery } from "convex/react";
import { addDays, addWeeks, format, parseISO, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePhone } from "@/hooks/use-phone";
import { useMemo, useState } from "react";
import { ShiftSheet, type OpenedShift } from "@/components/student/shift-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
	type CoveredDate,
	dateInNewYork,
	initialScheduleDate,
	shiftsForDate,
} from "@/lib/read-only-schedule";
import { coverageMarks } from "@/lib/coverage-requests";
import { getStaffColor } from "@/lib/schedule-colors";
import { daysOfWeek, getShiftPosition, timeSlots } from "@/lib/schedule-utils";
import { calculateShiftLayout } from "@/lib/shift-layout-utils";
import { formatTime, formatTimeRange } from "@/lib/date-utils";

import { ScheduleAgenda } from "./schedule-agenda";

export type ReadOnlyShift = {
	_id: Id<"staffShifts">;
	userId: Id<"users">;
	userName: string;
	dayOfWeek: number;
	startTime: string;
	endTime: string;
	isCurrentUser: boolean;
	color: string;
};

function toISODate(date: Date) {
	return format(date, "yyyy-MM-dd");
}

function weekDates(date: string) {
	const monday = startOfWeek(parseISO(date), { weekStartsOn: 1 });

	return Array.from({ length: 5 }, (_, index) => addDays(monday, index));
}

function isWithinSemester(
	date: string,
	semester?: { startDate?: string; endDate?: string },
) {
	return (
		!semester?.startDate ||
		!semester.endDate ||
		(semester.startDate <= date && date <= semester.endDate)
	);
}

function completeSemesterRange(semester?: {
	startDate?: string;
	endDate?: string;
}) {
	return semester?.startDate && semester.endDate
		? { startDate: semester.startDate, endDate: semester.endDate }
		: undefined;
}

function scheduleNavigation(
	focusDate: string,
	semesterRange?: { startDate: string; endDate: string },
) {
	const dates = weekDates(focusDate);
	const previousWeek = toISODate(addWeeks(dates[0], -1));
	const nextWeek = toISODate(addWeeks(dates[0], 1));
	const previousWeekFriday = toISODate(addDays(parseISO(previousWeek), 4));

	return {
		dates,
		previousWeek,
		nextWeek,
		canMoveWeekBack:
			!semesterRange || previousWeekFriday >= semesterRange.startDate,
		canMoveWeekForward: !semesterRange || nextWeek <= semesterRange.endDate,
	};
}

function linkedScheduleDate(date: string | undefined, chosen: string | undefined, range?: { startDate: string; endDate: string }) {
	if (chosen || !date || !isWithinSemester(date, range)) return undefined;

	return date;
}

function useWeekFocus(semester: string | undefined, semesterRange: ReturnType<typeof completeSemesterRange>, target: string | undefined, today: string) {
	const [focusWithinSemester, setFocusWithinSemester] = useState<{
		semester: string | undefined;
		date: string;
	} | null>(null);

	const focusDate = focusWithinSemester && focusWithinSemester.semester === semester
		? focusWithinSemester.date
		: initialScheduleDate(target ?? today, semesterRange);

	const setFocusDate = (date: string) =>
		setFocusWithinSemester({ semester, date });

	return { focusDate, setFocusDate, highlight: focusWithinSemester ? undefined : target };
}

export function StudentScheduleSkeleton() {
	return <ReadOnlyScheduleCalendar preview />;
}

export function ReadOnlyScheduleCalendar({ preview = false, linkedDate }: { linkedDate?: string; preview?: boolean }) {
	const [chosenSemester, setChosenSemester] = useState<string>();
	const [today] = useState(() => dateInNewYork());

	const phone = usePhone();

	const [selectedShift, setSelectedShift] = useState<OpenedShift | null>(null);

	const query = chosenSemester ? { semester: chosenSemester } : { date: linkedDate };
	const result = useQuery(api.schedule.schedule.getStudentSchedule, preview ? "skip" : query);
	const loading = result === undefined;

	const data = result ?? {
		visibleSemesters: [],
		selectedSemester: undefined,
		holidays: [],
		schedule: null,
		coverage: [],
	};

	const requests = useQuery(api.coverage.listForStudent, preview ? "skip" : {});

	const marked = coverageMarks(requests);

	const selectedSemester = data.visibleSemesters.find(
		(item) => item.semester === data.selectedSemester,
	);

	const shifts = useMemo<ReadOnlyShift[]>(() => {
		const rawShifts = data.schedule?.shifts ?? [];
		const staffIds = [...new Set(rawShifts.map((shift) => shift.userId))];

		return rawShifts.map((shift) => ({
			...shift,
			color: getStaffColor(staffIds.indexOf(shift.userId)),
		}));
	}, [data.schedule?.shifts]);

	const semesterRange = completeSemesterRange(selectedSemester);

	const target = linkedScheduleDate(linkedDate, chosenSemester, semesterRange);

	const { focusDate, setFocusDate, highlight } = useWeekFocus(data.selectedSemester, semesterRange, target, today);

	const { dates, previousWeek, nextWeek, canMoveWeekBack, canMoveWeekForward } =
		scheduleNavigation(focusDate, semesterRange);

	const openShift = (shift: ReadOnlyShift, date: string) => {
		setSelectedShift({ shift, date });
	};

	const content = (
		<div className="space-y-4">
			<Card className="overflow-hidden max-md:gap-0 max-md:border-0 max-md:bg-transparent max-md:py-0 max-md:shadow-none">
				<div className="space-y-3 md:space-y-5 md:p-6">
					<div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
						<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
							<div className="max-md:hidden">
								<p className="text-sm text-muted-foreground">
									Published weekly staffing coverage
								</p>
							</div>
							{loading && (
								<Select>
									<SelectTrigger className="w-full sm:w-48">
										<SelectValue />
									</SelectTrigger>
								</Select>
							)}
							{data.selectedSemester && (
								<Select
									value={data.selectedSemester}
									onValueChange={setChosenSemester}
								>
									<SelectTrigger aria-label="Semester" className="w-full sm:w-48">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{data.visibleSemesters.map((item) => (
											<SelectItem key={item.semester} value={item.semester}>
												{item.semester}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							)}
						</div>

						<div className="hidden items-center gap-2 md:flex">
							<Button
								variant="outline"
								size="icon"
								aria-label="Previous week"
								disabled={!canMoveWeekBack}
								onClick={() => setFocusDate(previousWeek)}
							>
								<ChevronLeft className="h-4 w-4" />
							</Button>
							<div className="min-w-40 text-center text-sm font-medium">
								{format(dates[0], "MMM d")}–{format(dates[4], "MMM d, yyyy")}
							</div>
							<Button
								variant="outline"
								onClick={() =>
									setFocusDate(
										initialScheduleDate(dateInNewYork(), semesterRange),
									)
								}
							>
								Today
							</Button>
							<Button
								variant="outline"
								size="icon"
								aria-label="Next week"
								disabled={!canMoveWeekForward}
								onClick={() => setFocusDate(nextWeek)}
							>
								<ChevronRight className="h-4 w-4" />
							</Button>
						</div>
					</div>

					{phone ? (
						<ScheduleAgenda
							key={data.selectedSemester}
							linkedDate={target}
							semester={semesterRange}
							shifts={shifts}
							holidays={data.holidays}
							coverage={data.coverage}
							needsCover={marked}
							published={loading || data.schedule !== null}
							preview={loading}
							onShiftClick={openShift}
						/>
					) : (
						<section
							className="hidden overflow-x-auto md:block"
							aria-label="Weekly staff schedule"
							tabIndex={0}
						>
							<WeekGrid
								highlight={highlight}
								dates={dates}
								semester={semesterRange}
								shifts={shifts}
								holidays={data.holidays}
								coverage={data.coverage}
								needsCover={marked}
								onShiftClick={openShift}
							/>
						</section>
					)}
				</div>
			</Card>

			{selectedShift && <ShiftSheet opened={selectedShift} onClose={() => setSelectedShift(null)} />}
		</div>
	);

	return loading ? <LoadingRegion>{content}</LoadingRegion> : content;
}

function WeekGrid({
	highlight,
	dates,
	semester,
	shifts,
	holidays,
	coverage,
	needsCover,
	onShiftClick,
}: {
	highlight?: string;
	dates: Date[];
	semester?: { startDate: string; endDate: string };
	shifts: ReadOnlyShift[];
	holidays: Array<{ date: string; name: string; isSubstitution: boolean }>;
	coverage: CoveredDate[];
	needsCover: Set<string>;
	onShiftClick: (shift: ReadOnlyShift, date: string) => void;
}) {
	return (
		<div className="min-w-[900px] overflow-hidden rounded-lg border">
			<div className="grid grid-cols-[80px_repeat(5,1fr)] border-b bg-muted/50">
				<div className="p-3 text-xs font-medium text-muted-foreground">
					Time
				</div>
				{dates.map((date, index) => {
					const isoDate = toISODate(date);
					const holiday = holidays.find((item) => item.date === isoDate);

					return (
						<div key={isoDate} data-linked={isoDate === highlight} className="border-l p-3 text-center data-[linked=true]:bg-accent-soft data-[linked=true]:text-primary">
							<div className="text-sm font-semibold">{daysOfWeek[index]}</div>
							<div className="text-xs text-muted-foreground">
								{format(date, "MMM d")}
							</div>
							{holiday && (
								<div className="truncate text-xs text-primary">
									{holiday.name}
								</div>
							)}
						</div>
					);
				})}
			</div>
			<div className="grid grid-cols-[80px_repeat(5,1fr)]">
				<TimeLabels />
				{dates.map((date) => (
					<ScheduleDay
						key={toISODate(date)}
						date={date}
						semester={semester}
						shifts={shifts}
						holidays={holidays}
						coverage={coverage}
						needsCover={needsCover}
						onShiftClick={onShiftClick}
					/>
				))}
			</div>
		</div>
	);
}

function TimeLabels() {
	return (
		<div className="border-r">
			{timeSlots.map((time) => (
				<div
					key={time}
					className="h-16 border-b px-2 py-2 text-xs text-muted-foreground last:border-b-0"
				>
					{formatTime(time)}
				</div>
			))}
		</div>
	);
}

function ScheduleDay({
	date,
	semester,
	shifts,
	holidays,
	coverage,
	needsCover,
	onShiftClick,
}: {
	date: Date;
	semester?: { startDate: string; endDate: string };
	shifts: ReadOnlyShift[];
	holidays: Array<{ date: string; name: string; isSubstitution: boolean }>;
	coverage: CoveredDate[];
	needsCover: Set<string>;
	onShiftClick: (shift: ReadOnlyShift, date: string) => void;
}) {
	const isoDate = toISODate(date);

	const dayShifts = shiftsForDate({
		date: isoDate,
		semester,
		shifts,
		holidays,
		coverage,
	});

	const dayOfWeek = date.getDay() - 1;
	const displayShifts = dayShifts.map((shift) => ({ ...shift, dayOfWeek }));
	const layouts = calculateShiftLayout(displayShifts, dayOfWeek);
	const outsideSemester = semester && !isWithinSemester(isoDate, semester);

	return (
		<div
			className={`relative border-l ${outsideSemester ? "bg-muted/40" : ""}`}
		>
			{timeSlots.map((time, index) => (
				<div
					key={time}
					className={`h-16 border-b last:border-b-0 ${index % 2 === 0 ? "bg-muted/10" : ""}`}
				/>
			))}
			<div className="pointer-events-none absolute inset-0">
				{displayShifts.map((shift) => {
					const position = getShiftPosition(shift.startTime, shift.endTime);
					const layout = layouts.get(shift._id);
					const needed = needsCover.has(`${shift._id}|${isoDate}`);

					return (
						<button
							key={shift._id}
							type="button"
							className={`pointer-events-auto absolute rounded-md border-l-2 p-2 text-left shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${shift.color} ${shift.isCurrentUser ? "ring-2 ring-primary" : ""} ${needed ? "outline-2 outline-offset-1 outline-dashed outline-warn" : ""}`}
							style={{
								top: position.top,
								height: position.height,
								left: layout?.left ?? "4px",
								width: layout?.width ?? "calc(100% - 8px)",
							}}
							onClick={() => onShiftClick(shift, isoDate)}
							aria-label={`${shift.userName}, ${formatTime(shift.startTime)} to ${formatTime(shift.endTime)}${needed ? ", needs cover" : ""}`}
						>
							<div className="flex min-w-0 items-center gap-1">
								<span className="truncate text-xs font-semibold">
									{shift.userName}
								</span>
								{shift.isCurrentUser && (
									<Badge className="px-1 py-0 text-xs">You</Badge>
								)}
							</div>
							<div className="truncate text-xs opacity-75">
								{formatTimeRange(shift.startTime, shift.endTime)}
							</div>
							{needed && <div className="truncate text-xs font-semibold text-warn">Needs cover</div>}
						</button>
					);
				})}
			</div>
		</div>
	);
}
