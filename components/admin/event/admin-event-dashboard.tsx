"use client";

import { useMutation, useQuery } from "convex/react";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { EventFormSheet } from "./event-form-sheet";
import { useSheetUrl } from "@/hooks/use-sheet-url";
import { EventManagementList } from "@/components/admin/event/event-management-list";
import { EventCalendar } from "@/components/event-calendar";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { useCalendarPreferences } from "@/hooks/use-calendar-preferences";
import type { Id } from "@/convex/_generated/dataModel";
import { getConvexErrorMessage } from "@/lib/convex-error";
import type { Event } from "@/lib/types";

export function AdminEventDashboard() {
	const router = useRouter();

	const user = useQuery(api.users.getCurrentUser);

	const events = useQuery(api.events.listEvents, {}) ?? [];

	const deleteEvent = useMutation(api.events.deleteEvent);

	const pendingCounts =
		useQuery(api.signups.getPendingCountsForEvents, {
			eventIds: events.map((e) => e._id),
		}) ?? {};

	const eventSignupsData = useQuery(
		api.signups.getEventSignupsBatch,
		events.length > 0 ? { eventIds: events.map((e) => e._id) } : "skip",
	);

	const eventSignups = useMemo(() => {
		return eventSignupsData ?? {};
	}, [eventSignupsData]);

	const { value, openSheet, closeSheet } = useSheetUrl("eventForm");
	const editing = events.find((item) => item._id === value);
	const [eventToDelete, setEventToDelete] = useState<Id<"events"> | null>(null);
	const isLoading = user === undefined;

	const { isCalendarEnlarged, calendarView, handleEnlargeToggle, handleViewChange } =
		useCalendarPreferences(user?.preferences?.ui?.calendar);

	if (isLoading) {
		return <div className="text-muted-foreground">Loading...</div>;
	}

	const getPendingCount = (eventId: Id<"events">) => {
		return pendingCounts[eventId] ?? 0;
	};

	const handleDeleteEvent = (eventId: Id<"events">) => {
		setEventToDelete(eventId);
	};

	const confirmDeleteEvent = () => {
		if (!eventToDelete) return;
		deleteEvent({ eventId: eventToDelete }).then(
			() =>
				toast.success("Event Deleted", {
					description: "The event has been successfully deleted",
				}),
			(cause: unknown) =>
				toast.error(getConvexErrorMessage(cause, "Failed to delete event")),
		);
		setEventToDelete(null);
	};

	const handleEventClick = (event: Event) => {
		router.push(`/admin/event/${event._id}`);
	};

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
			{isCalendarEnlarged ? (
				<div className="space-y-6">
					<div className="w-full">
						<EventCalendar
							events={events}
							onEventClick={handleEventClick}
							getPendingCount={getPendingCount}
							isEnlarged={isCalendarEnlarged}
							onEnlargeToggle={handleEnlargeToggle}
							eventSignups={eventSignups}
							view={calendarView}
							onViewChange={handleViewChange}
						/>
					</div>
					<div className="w-full">
						<EventManagementList
							events={events}
							onEventClick={handleEventClick}
							onDeleteEvent={handleDeleteEvent}
							onEditEvent={openSheet}
							getPendingCount={getPendingCount}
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
							getPendingCount={getPendingCount}
							isEnlarged={isCalendarEnlarged}
							onEnlargeToggle={handleEnlargeToggle}
							eventSignups={eventSignups}
							view={calendarView}
							onViewChange={handleViewChange}
						/>
					</div>
					<div>
						<EventManagementList
							events={events}
							onEventClick={handleEventClick}
							onDeleteEvent={handleDeleteEvent}
							onEditEvent={openSheet}
							getPendingCount={getPendingCount}
							isEnlarged={isCalendarEnlarged}
						/>
					</div>
				</div>
			)}
			{(value === "new" || editing) && (
				<EventFormSheet key={value} event={editing} onClose={closeSheet} />
			)}
			<AlertDialog
				open={eventToDelete !== null}
				onOpenChange={(open) => !open && setEventToDelete(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete Event</AlertDialogTitle>
						<AlertDialogDescription>
							Are you sure you want to delete this event? This action cannot be
							undone and will remove all associated signups.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							onClick={confirmDeleteEvent}
							className="bg-destructive hover:bg-destructive/90"
						>
							Delete Event
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
