"use client";

import { EventsSkeleton } from "@/components/loading-states";
import { useQuery } from "convex/react";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { EventFormSheet } from "./event-form-sheet";
import { ManagedEventsList } from "./managed-events-list";
import { useSheetUrl } from "@/hooks/use-sheet-url";
import { EventCalendar } from "@/components/event-calendar";
import { Button } from "@/components/ui/button";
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
		return <EventsSkeleton managed />;
	}

	const pendingCounts = new Map(events.map((event) => [event._id, event.pendingCount]));

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between gap-4">
				<p className="text-muted-foreground">
					Manage Newbury Center events and review student staff signups
				</p>
				<Button
					onClick={() => openSheet("new")}
					className="size-11 shrink-0 p-0 lg:w-auto lg:px-4"
					aria-label="Create new event"
				>
					<Plus className="h-4 w-4" />
					<span className="hidden lg:inline">Create New Event</span>
				</Button>
			</div>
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
