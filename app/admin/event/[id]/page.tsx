"use client";

import { useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { EditEventDialog } from "@/components/admin/event/edit-event-dialog";
import { EventInfoCard } from "@/components/admin/event/event-info-card";
import { EventSignupsCard } from "@/components/admin/event/event-signups-card";
import { EventStatisticsCard } from "@/components/admin/event/event-statistics-card";
import { RemoveSignupDialog } from "@/components/admin/event/remove-signup-dialog";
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
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/convex/_generated/api";
import { useEventManagement } from "@/hooks/use-event-management";

export default function EventDetailPage() {
	const routeParams = useParams<{ id: string }>();

	const user = useQuery(api.users.getCurrentUser);

	const events = useQuery(api.events.listEvents, {});

	const event = events?.find((e) => e._id === routeParams.id);

	const eventSignups =
		useQuery(
			api.signups.getEventSignups,
			event ? { eventId: event._id } : "skip",
		) ?? [];

	const searchParams = useSearchParams();
	const router = useRouter();
	const editDialogOpen = searchParams.get("edit") === "1";

	const isLoading = user === undefined || events === undefined;

	const {
		signupToRemove,
		setSignupToRemove,
		showDeleteDialog,
		setShowDeleteDialog,
		handleApprove,
		confirmRemoveStudent,
		handleDeleteEvent,
	} = useEventManagement(event?._id);

	if (isLoading) {
		return (
			<div className="flex min-h-[60vh] flex-col items-center justify-center">
				<div className="scale-150 mb-4">
					<Spinner />
				</div>
				<div className="text-center text-muted-foreground text-xl font-medium">
					Loading event details...
				</div>
			</div>
		);
	}

	if (!event) {
		return (
			<div className="flex min-h-[60vh] items-center justify-center text-center">
				<div>
					<h2 className="text-xl font-bold mb-2">Event Not Found</h2>
					<p className="text-muted-foreground mb-4">
						The event you&apos;re looking for doesn&apos;t exist.
					</p>
					<Button onClick={() => router.push("/admin")}>
						<ArrowLeft className="h-4 w-4 mr-2" />
						Back to Dashboard
					</Button>
				</div>
			</div>
		);
	}

	const signups = eventSignups;
	const pendingSignups = signups.filter((s) => s.status === "PENDING");
	const scheduledSignups = signups.filter((s) => s.status === "SCHEDULED");

	const handleOpenEdit = () => {
		router.push(`/admin/event/${routeParams.id}?edit=1`);
	};

	const handleCloseEdit = (open: boolean) => {
		if (!open) {
			router.push(`/admin/event/${routeParams.id}`);
		}
	};

	return (
		<div>
			<Button
				variant="ghost"
				onClick={() => router.push("/admin")}
				className="mb-6"
			>
				<ArrowLeft className="h-4 w-4 mr-2" />
				Back to Dashboard
			</Button>

			<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
				<div className="lg:col-span-2 space-y-6">
					<EventInfoCard
						event={event}
						onEdit={handleOpenEdit}
						onDelete={() => setShowDeleteDialog(true)}
					/>

					<EventSignupsCard
						signups={signups}
						eventStartTime={event.startTime}
						eventEndTime={event.endTime}
						onApprove={handleApprove}
						onRemove={setSignupToRemove}
					/>
				</div>

				<div>
					<EventStatisticsCard
						totalSignups={signups.length}
						pendingSignups={pendingSignups.length}
						scheduledSignups={scheduledSignups.length}
						spotsAvailable={event.spotsAvailable}
					/>
				</div>
			</div>
			<EditEventDialog
				event={event}
				open={editDialogOpen}
				onOpenChange={handleCloseEdit}
			/>
			<RemoveSignupDialog
				signup={signupToRemove}
				onCancel={() => setSignupToRemove(null)}
				onConfirm={confirmRemoveStudent}
			/>
			<AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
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
							onClick={() => void handleDeleteEvent()}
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
