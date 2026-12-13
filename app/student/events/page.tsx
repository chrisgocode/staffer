"use client";

import { PhoneAgenda } from "@/components/student/event/phone-agenda";
import { usePhone } from "@/hooks/use-phone";

import { EventsSkeleton } from "@/components/event-loading";
import { useQuery } from "convex/react";
import { useSheetUrl } from "@/hooks/use-sheet-url";
import { CalendarCheck, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTodayInNewYork } from "@/hooks/use-today-in-new-york";
import { useMemo, useState } from "react";
import { EventCalendar } from "@/components/event-calendar";
import { EventDetailDialog } from "@/components/student/event/event-detail-dialog";
import { UpcomingEventsList } from "@/components/student/event/upcoming-events-list";
import { api } from "@/convex/_generated/api";
import { useCalendarPreferences } from "@/hooks/use-calendar-preferences";
import type { Event } from "@/lib/types";

function useFitFilter(events: Event[]) {
	const [active, setActive] = useState(false);
	const today = useTodayInNewYork();
	const result = useQuery(api.upcomingWork.listMyFits, active ? { refreshDate: today } : "skip");
	const matches = new Set(result?.ids);
	const visible = active && result ? events.filter((event) => matches.has(event._id)) : events;

	return {
		visible,
		hideResults: active && (result?.ids.length ?? 0) === 0,
		control: (
			<div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
				<Button variant={active ? "default" : "outline"} aria-pressed={active}
					className="min-h-11 rounded-full" onClick={() => setActive(!active)}>
					{active ? <Check aria-hidden /> : <CalendarCheck aria-hidden />}
					Fits my schedule
				</Button>
				{active && <output className="text-sm text-muted-foreground">
					{fitSummary(result)}
				</output>}
			</div>
		),
	};
}

function fitSummary(result?: { ids: string[]; unknown: boolean } | null) {
	if (result === undefined) return "Checking your schedule…";

	if (!result) return "Schedule checks are unavailable.";

	if (!result.ids.length && result.unknown) return "Class schedule missing for some dates. Turn off this filter to see all events.";

	if (!result.ids.length) return "No open events fit your full schedule. Turn off this filter to explore partial shifts.";

	return "Open events that fit in full, including your time off.";
}

export default function StudentEventsPage() {
	const { value: eventId, openSheet, closeSheet } = useSheetUrl("event");

	const phone = usePhone();
	const user = useQuery(api.users.getCurrentUser);

	const rawEvents = useQuery(api.events.listEvents, {});

	const events = useMemo(() => rawEvents ?? [], [rawEvents]);

	const { visible, control, hideResults } = useFitFilter(events);

	const userSignups = useQuery(api.signups.getUserSignups, {});

	const eventSignupsData = useQuery(
		api.signups.getPublicEventSignupsBatch,
		events.length > 0 ? { eventIds: events.map((e) => e._id) } : "skip",
	);

	const eventSignups = useMemo(() => {
		return eventSignupsData ?? {};
	}, [eventSignupsData]);

	const isLoading = user === undefined || rawEvents === undefined || userSignups === undefined;

	const { isCalendarEnlarged, calendarView, handleEnlargeToggle, handleViewChange } =
		useCalendarPreferences(user?.preferences?.ui?.calendar);

	const selectedEvent = useMemo(() => {
		if (!eventId || events.length === 0) return null;

		return events.find((e) => e._id === eventId) ?? null;
	}, [eventId, events]);

	const dialogOpen = !!selectedEvent;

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
			{control}
			{!hideResults && (phone ? (
				<PhoneAgenda events={visible} signups={userSignups} onOpen={handleEventClick}
					calendar={<EventCalendar events={visible} onEventClick={handleEventClick}
						eventSignups={eventSignups} view={calendarView} onViewChange={handleViewChange} />}
				/>
			) : (
				<div className={isCalendarEnlarged ? "space-y-6" : "grid grid-cols-1 lg:grid-cols-3 gap-6"}>
					<div className={isCalendarEnlarged ? "w-full" : "lg:col-span-2"}>
						<EventCalendar
							events={visible}
							onEventClick={handleEventClick}
							isEnlarged={isCalendarEnlarged}
							onEnlargeToggle={handleEnlargeToggle}
							eventSignups={eventSignups}
							view={calendarView}
							onViewChange={handleViewChange}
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
			<EventDetailDialog
				key={eventId}
				event={selectedEvent}
				open={dialogOpen}
				onOpenChange={handleDialogClose}
			/>
		</>
	);
}
