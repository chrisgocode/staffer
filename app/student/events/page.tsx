"use client";

import { useQuery } from "convex/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { EventCalendar } from "@/components/event-calendar";
import { EventDetailDialog } from "@/components/student/event/event-detail-dialog";
import { UpcomingEventsList } from "@/components/student/event/upcoming-events-list";
import { api } from "@/convex/_generated/api";
import { useCalendarPreferences } from "@/hooks/use-calendar-preferences";
import type { Event } from "@/lib/types";

export default function StudentEventsPage() {
	const router = useRouter();
	const searchParams = useSearchParams();

	const user = useQuery(api.users.getCurrentUser);

	const rawEvents = useQuery(api.events.listEvents, {});

	const events = useMemo(() => rawEvents ?? [], [rawEvents]);

	const userSignups =
		useQuery(api.signups.getUserSignups, {}) ?? [];

	const eventSignupsData = useQuery(
		api.signups.getPublicEventSignupsBatch,
		events.length > 0
			? { eventIds: events.map((e) => e._id) }
			: "skip",
	);

	const eventSignups = useMemo(() => {
		return eventSignupsData ?? {};
	}, [eventSignupsData]);

	const isLoading = user === undefined;

	const {
		isCalendarEnlarged,
		calendarView,
		handleEnlargeToggle,
		handleViewChange,
	} = useCalendarPreferences(user?.preferences?.ui?.calendar);

	const eventId = searchParams.get("id");

	const selectedEvent = useMemo(() => {
		if (!eventId || events.length === 0) return null;

		return events.find((e) => e._id === eventId) ?? null;
	}, [eventId, events]);

	const dialogOpen = !!selectedEvent;

	if (isLoading) {
		return <div className="text-muted-foreground">Loading...</div>;
	}

	const handleEventClick = (event: Event) => {
		router.push(`/student/events?id=${event._id}`, { scroll: false });
	};

	const handleDialogClose = (open: boolean) => {
		if (!open) {
			router.push("/student/events", { scroll: false });
		}
	};

	return (
		<>
			<p className="mb-6 text-muted-foreground">
				Sign up for Newbury Center events!
			</p>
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
			<EventDetailDialog
				event={selectedEvent}
				open={dialogOpen}
				onOpenChange={handleDialogClose}
			/>
		</>
	);
}
