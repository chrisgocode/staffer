"use client";

import { PhoneAgenda } from "@/components/student/event/phone-agenda";
import { usePhone } from "@/hooks/use-phone";

import { EventsSkeleton } from "@/components/event-loading";
import { useQuery } from "convex/react";
import { useSheetUrl } from "@/hooks/use-sheet-url";
import { useMemo } from "react";
import { EventCalendar } from "@/components/event-calendar";
import { EventDetailDialog } from "@/components/student/event/event-detail-dialog";
import { UpcomingEventsList } from "@/components/student/event/upcoming-events-list";
import { api } from "@/convex/_generated/api";
import { useCalendarPreferences } from "@/hooks/use-calendar-preferences";
import type { Event } from "@/lib/types";

export default function StudentEventsPage() {
	const { value: eventId, openSheet, closeSheet } = useSheetUrl("event");

	const phone = usePhone();
	const user = useQuery(api.users.getCurrentUser);

	const rawEvents = useQuery(api.events.listEvents, {});

	const events = useMemo(() => rawEvents ?? [], [rawEvents]);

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
			{phone ? (
				<PhoneAgenda events={events} signups={userSignups} onOpen={handleEventClick}
					calendar={<EventCalendar events={events} onEventClick={handleEventClick}
						eventSignups={eventSignups} view={calendarView} onViewChange={handleViewChange} />}
				/>
			) : (
				<>
					<p className="mb-6 text-muted-foreground">Sign up for Newbury Center events!</p>
					{isCalendarEnlarged ? (
						<div className="space-y-6">
							<div className="w-full">
								<EventCalendar
									events={events}
									onEventClick={handleEventClick}
									isEnlarged={isCalendarEnlarged}
									onEnlargeToggle={handleEnlargeToggle}
									eventSignups={eventSignups}
									view={calendarView}
									onViewChange={handleViewChange}
								/>
							</div>
							<div className="w-full">
								<UpcomingEventsList
									events={events}
									signups={userSignups}
									onEventClick={handleEventClick}
									isEnlarged={isCalendarEnlarged}
								/>
							</div>
						</div>
					) : (
						<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
							<div className="lg:col-span-2">
								<EventCalendar
									events={events}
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
									events={events}
									signups={userSignups}
									onEventClick={handleEventClick}
									isEnlarged={isCalendarEnlarged}
								/>
							</div>
						</div>
					)}
				</>
			)}
			<EventDetailDialog
				key={eventId}
				event={selectedEvent}
				open={dialogOpen}
				onOpenChange={handleDialogClose}
			/>
		</>
	);
}
