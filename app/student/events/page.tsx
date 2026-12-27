"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PhoneAgenda } from "@/components/student/event/phone-agenda";
import { usePhone } from "@/hooks/use-phone";

import { OptionalBoundary } from "@/components/error-boundaries";
import { EventsSkeleton } from "@/components/event-loading";
import { useQuery } from "convex/react";
import { useSheetUrl } from "@/hooks/use-sheet-url";
import Link from "next/link";
import { CalendarCheck, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTodayInNewYork } from "@/hooks/use-today-in-new-york";
import { useMemo, useState } from "react";
import { EventCalendar } from "@/components/event-calendar";
import { EventDetailDialog } from "@/components/student/event/event-detail-dialog";
import { UpcomingEventsList } from "@/components/student/event/upcoming-events-list";
import { FitFilterEmpty } from "@/components/student/event/fit-filter-empty";
import { fitFilterView } from "@/lib/fit-filter";
import { parseLocalDate } from "@/lib/date-utils";
import { dateInNewYork } from "@/lib/read-only-schedule";
import {
	calendarEvents,
	LAST_EVENT_DATE,
	openedEvent,
	pastEventsShown,
	pastEventsToPrepare,
	recentEventsFrom,
} from "@/lib/student-events";
import { api } from "@/convex/_generated/api";
import { useCalendarPreferences } from "@/hooks/use-calendar-preferences";
import type { Event } from "@/lib/types";

function FitSummary({ view }: { view: ReturnType<typeof fitFilterView> }) {
	if (view.kind === "checking") return <output className="text-sm text-muted-foreground">Checking your schedule…</output>;

	if (view.kind === "unavailable") return <output className="text-sm text-muted-foreground">Schedule checks are unavailable.</output>;

	if (view.kind !== "results") return null;

	return (
		<output className="text-sm text-muted-foreground">
			Open events that fit in full, including your time off.
			{view.missingSchedule && <> Dates without a class schedule are hidden. <Link href="/student/settings#schedule"
				className="font-medium text-primary underline-offset-4 hover:underline">Add class schedule</Link></>}
		</output>
	);
}

function useFitFilter(events: Event[]) {
	const [active, setActive] = useState(false);
	const today = useTodayInNewYork();
	const result = useQuery(api.upcomingWork.listMyFits, active ? { refreshDate: today } : "skip");
	const view = fitFilterView(result);
	const matches = new Set<string>(view.kind === "results" ? result?.ids : []);
	const filtering = active && view.kind === "results";
	const empty = active && (view.kind === "noSchedule" || view.kind === "noneOpen" || view.kind === "noneFit") ? view : null;

	return {
		visible: filtering ? events.filter((event) => matches.has(event._id)) : events,
		empty: empty && <FitFilterEmpty view={empty} onShowAll={() => setActive(false)} />,
		control: (
			<div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
				<Button variant={active ? "default" : "outline"} aria-pressed={active}
					className="min-h-11 rounded-full" onClick={() => setActive(!active)}>
					{active ? <Check aria-hidden /> : <CalendarCheck aria-hidden />}
					Fits my schedule
				</Button>
				{active && <FitSummary view={view} />}
			</div>
		),
	};
}

function PreparePastEvents({ range }: { range: NonNullable<ReturnType<typeof pastEventsToPrepare>> }) {
	useQuery(api.events.getEventsByDateRange, range);

	return null;
}

function useStudentEvents() {
	const [recentFrom] = useState(() => recentEventsFrom(dateInNewYork()));
	const [shownDate, setShownDate] = useState(() => parseLocalDate(dateInNewYork()));
	const recentEvents = useQuery(api.events.getEventsByDateRange, { startDate: recentFrom, endDate: LAST_EVENT_DATE });
	const pastShown = pastEventsShown(recentFrom, shownDate);
	const pastEvents = useQuery(api.events.getEventsByDateRange, pastShown ?? "skip");
	const loading = recentEvents === undefined;
	const loadingPast = pastShown !== null && pastEvents === undefined;
	const pastToPrepare = loading || loadingPast ? null : pastEventsToPrepare(recentFrom, shownDate);

	const events = useMemo(
		() => calendarEvents(recentEvents ?? [], pastEvents ?? []),
		[recentEvents, pastEvents],
	);

	return { loading, events, loadingPast, pastToPrepare, showDate: setShownDate };
}

function useOpenedEvent(eventId: string | null, events: Event[]) {
	const listedEvent = events.find((event) => event._id === eventId);
	const linkedEvent = useQuery(api.events.getEvent, eventId !== null && !listedEvent ? { eventId } : "skip");

	return openedEvent(eventId, listedEvent, linkedEvent);
}

export default function StudentEventsPage() {
	const { value: eventId, openSheet, closeSheet } = useSheetUrl("event");

	const phone = usePhone();
	const user = useQuery(api.users.getCurrentUser);

	const { loading: loadingEvents, events, loadingPast, pastToPrepare, showDate } = useStudentEvents();

	const { visible, control, empty } = useFitFilter(events);

	const userSignups = useQuery(api.signups.mySignupSummaries, {});

	const isLoading = user === undefined || loadingEvents || userSignups === undefined;

	const { isCalendarEnlarged, calendarView, handleEnlargeToggle, handleViewChange } =
		useCalendarPreferences(user?.preferences?.ui?.calendar);

	const opened = useOpenedEvent(eventId, events);

	if (isLoading) {
		return <EventsSkeleton enlarged={isCalendarEnlarged} view={calendarView} />;
	}

	const handleEventClick = (event: Event) => {
		openSheet(event._id);
	};

	const handleDialogClose = (open: boolean) => {
		if (!open) {
			closeSheet();
		}
	};

	return (
		<>
			{pastToPrepare && (
				<OptionalBoundary key={pastToPrepare.startDate}>
					<PreparePastEvents range={pastToPrepare} />
				</OptionalBoundary>
			)}
			{control}
			{empty ?? (phone ? (
				<PhoneAgenda events={visible} signups={userSignups} onOpen={handleEventClick}
					calendar={<EventCalendar events={visible} onEventClick={handleEventClick}
						view={calendarView} onViewChange={handleViewChange}
						loadingPast={loadingPast} onDateChange={showDate} />}
				/>
			) : (
				<div className={isCalendarEnlarged ? "space-y-6" : "grid grid-cols-1 lg:grid-cols-3 gap-6"}>
					<div className={isCalendarEnlarged ? "w-full" : "lg:col-span-2"}>
						<EventCalendar
							events={visible}
							onEventClick={handleEventClick}
							isEnlarged={isCalendarEnlarged}
							onEnlargeToggle={handleEnlargeToggle}
							view={calendarView}
							onViewChange={handleViewChange}
							loadingPast={loadingPast}
							onDateChange={showDate}
						/>
					</div>
					<div>
						<UpcomingEventsList
							events={visible}
							signups={userSignups}
							onEventClick={handleEventClick}
							isEnlarged={isCalendarEnlarged}
						/>
					</div>
				</div>
			))}
			{opened.kind === "unavailable" && (
				<Dialog open onOpenChange={handleDialogClose}>
					<DialogContent className="bg-surface">
						<DialogTitle>Event unavailable</DialogTitle>
						<DialogDescription>
							This event may have been removed or the link may be out of date.
						</DialogDescription>
						<Button onClick={closeSheet}>Browse events</Button>
					</DialogContent>
				</Dialog>
			)}
			<EventDetailDialog
				key={eventId}
				event={opened.kind === "open" ? opened.event : null}
				open={opened.kind === "open"}
				onOpenChange={handleDialogClose}
			/>
		</>
	);
}
