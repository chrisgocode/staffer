"use client";

import { EventsSkeleton } from "@/components/event-loading";
import { useQuery } from "convex/react";
import { ManagedEventsHeader } from "./managed-events-header";
import { useRouter } from "next/navigation";
import { EventFormSheet } from "./event-form-sheet";
import { ManagedEventsList } from "./managed-events-list";
import { useSheetUrl } from "@/hooks/use-sheet-url";
import { EventCalendar } from "@/components/event-calendar";
import { api } from "@/convex/_generated/api";
import { useCalendarPreferences } from "@/hooks/use-calendar-preferences";
import { cn } from "@/lib/utils";
import type { Event } from "@/lib/types";

export function AdminEventDashboard() {
	const router = useRouter();

	const user = useQuery(api.users.getCurrentUser);

	const events = useQuery(api.events.listManagedEvents, {});

	const eventSignups =
		useQuery(
			api.signups.getEventSignupsBatch,
			events && events.length > 0 ? { eventIds: events.map((e) => e._id) } : "skip",
		) ?? {};

	const { value, openSheet, closeSheet } = useSheetUrl("eventForm");
	const editing = events?.find((item) => item._id === value);

	const { isCalendarEnlarged, calendarView, handleEnlargeToggle, handleViewChange } =
		useCalendarPreferences(user?.preferences?.ui?.calendar);

	if (user === undefined || events === undefined) {
		return <EventsSkeleton managed enlarged={isCalendarEnlarged} view={calendarView} />;
	}

	const pendingCounts = new Map(events.map((event) => [event._id, event.pendingCount]));

	return (
		<div className="space-y-6">
			<ManagedEventsHeader onCreate={() => openSheet("new")} />
			<div className={cn("grid gap-6", !isCalendarEnlarged && "lg:grid-cols-3")}>
				<div className={cn("hidden lg:block", !isCalendarEnlarged && "lg:col-span-2")}>
					<EventCalendar
						events={events}
						onEventClick={(event: Event) => router.push(`/admin/event/${event._id}`)}
						getPendingCount={(eventId) => pendingCounts.get(eventId) ?? 0}
						isEnlarged={isCalendarEnlarged}
						onEnlargeToggle={handleEnlargeToggle}
						eventSignups={eventSignups}
						view={calendarView}
						onViewChange={handleViewChange}
					/>
				</div>
				<ManagedEventsList events={events} onEditEvent={openSheet} />
			</div>
			{(value === "new" || editing) && (
				<EventFormSheet key={value} event={editing} onClose={closeSheet} />
			)}
		</div>
	);
}
