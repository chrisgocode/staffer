"use client";

import { useMutation, useQuery } from "convex/react";
import { Calendar, Clock, MapPin, Users } from "lucide-react";
import { useReducer } from "react";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/convex/_generated/api";
import { formatDate, formatTimeRange } from "@/lib/date-utils";
import {
	eventDialogSubmission,
	eventDialogTransition,
	eventDialogView,
	initialEventDialogState,
	type SubmissionProblem,
} from "@/lib/event-dialog-mode";
import type { Event } from "@/lib/types";
import {
	AvailabilityForm,
	EventRoster,
	YourSignup,
} from "./event-signup-sections";

const submissionProblemToast = {
	eventFull: {
		title: "Event Full",
		description: "No spots available for this event",
	},
	invalidTimeRange: {
		title: "Invalid Time Range",
		description: "Please select valid time ranges within the event hours",
	},
	overlappingTimeslots: {
		title: "Overlapping Timeslots",
		description: "Your two timeslots can't overlap",
	},
} satisfies Record<SubmissionProblem, { title: string; description: string }>;

interface EventDetailDialogProps {
	event: Event | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

function useEventSignups(event: Event | null) {
	const user = useQuery(api.users.getCurrentUser);
	const hasActiveAccess = user?.accessStatus === "ACTIVE";

	const userSignups = useQuery(
		api.signups.getUserSignups,
		hasActiveAccess ? {} : "skip",
	);

	const eventSignups = useQuery(
		api.signups.getPublicEventSignups,
		event && hasActiveAccess ? { eventId: event._id } : "skip",
	);

	return {
		user,
		userSignups: userSignups ?? [],
		eventSignups: eventSignups ?? [],
	};
}

export function EventDetailDialog({
	event,
	open,
	onOpenChange,
}: EventDetailDialogProps) {
	const { user, userSignups, eventSignups } = useEventSignups(event);
	const addSignup = useMutation(api.signups.signupForEvent);
	const updateSignup = useMutation(api.signups.editSignupEvent);
	const deleteSignup = useMutation(api.signups.cancelSignup);

	const [dialog, dispatch] = useReducer(
		eventDialogTransition,
		undefined,
		initialEventDialogState,
	);

	if (!event) return null;

	const existingSignup = userSignups.find(
		(signup) => signup.eventId === event._id,
	);

	const viewer = {
		isStudent: user?.role === "STUDENT",
		hasSignup: existingSignup !== undefined,
		signupStatus: existingSignup?.status,
	};

	const view = eventDialogView(dialog, viewer, event);

	const handleEditSignup = () => {
		if (existingSignup) {
			dispatch({
				type: "editPressed",
				signupTimeslots: existingSignup.timeslots,
			});
		}
	};

	const handleSignUp = () => {
		if (!user) return;

		const submission = eventDialogSubmission(dialog, viewer, event);

		if (!submission) return;

		if (submission.kind === "blocked") {
			const { title, description } =
				submissionProblemToast[submission.problem];

			toast.error(title, { description });

			return;
		}

		if (submission.kind === "update" && existingSignup) {
			updateSignup({
				signupId: existingSignup._id,
				timeslots: submission.timeslots,
			}).then(
				() =>
					toast.success("Signup Updated", {
						description: "Your availability has been updated",
					}),
				(cause: unknown) =>
					toast.error(getConvexErrorMessage(cause, "Failed to update signup")),
			);
		} else {
			addSignup({ eventId: event._id, timeslots: submission.timeslots }).then(
				() =>
					toast.success("You are signed up for this event", {
						description: "Your signup is pending admin approval",
					}),
				(cause: unknown) =>
					toast.error(getConvexErrorMessage(cause, "Failed to sign up")),
			);
		}

		dispatch({ type: "submitted" });
		onOpenChange(false);
	};

	const handleCancelSignup = () => {
		if (!view.confirmingCancel) {
			dispatch({ type: "cancelSignupPressed" });

			return;
		}

		if (!existingSignup) return;
		deleteSignup({ signupId: existingSignup._id }).then(
			() => {
				toast.success("Signup Cancelled", {
					description: "You have been removed from this event",
				});
				dispatch({ type: "cancelConfirmed" });
				onOpenChange(false);
			},
			(cause: unknown) => {
				toast.error(getConvexErrorMessage(cause, "Failed to cancel signup"));
				dispatch({ type: "cancelFailed" });
			},
		);
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(newOpen) => {
				if (!newOpen) dispatch({ type: "closed" });

				onOpenChange(newOpen);
			}}
		>
			<DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto">
				<DialogHeader>
					<DialogTitle className="text-xl">{event.title}</DialogTitle>
					<DialogDescription>{event.description}</DialogDescription>
				</DialogHeader>
				<div className="space-y-4 mt-4">
					<div className="flex items-center gap-2 text-sm">
						<Calendar className="h-4 w-4 text-muted-foreground" />
						<span>{formatDate(event.date)}</span>
					</div>
					<div className="flex items-center gap-2 text-sm">
						<Clock className="h-4 w-4 text-muted-foreground" />
						<span>
							{formatTimeRange(event.startTime, event.endTime)}
						</span>
					</div>
					<div className="flex items-center gap-2 text-sm">
						<MapPin className="h-4 w-4 text-muted-foreground" />
						<span>{event.location}</span>
					</div>
					<div className="flex items-center gap-2 text-sm">
						<Users className="h-4 w-4 text-muted-foreground" />
						<span>
							{event.spotsAvailable} of {event.spotsTotal} spots available
						</span>
					</div>

					<EventRoster signups={eventSignups} currentUserId={user?._id} />

					{view.showsAvailabilityForm && (
						<AvailabilityForm
							view={view}
							event={event}
							timeslots={dialog.timeslots}
							dispatch={dispatch}
						/>
					)}

					{existingSignup && view.showsSignupSummary && (
						<YourSignup
							signup={existingSignup}
							view={view}
							onEdit={handleEditSignup}
							onCancel={handleCancelSignup}
						/>
					)}

					{view.showsAvailabilityForm && (
						<div className="flex gap-2">
							{view.showsBack && (
								<Button
									variant="outline"
									onClick={() => dispatch({ type: "backPressed" })}
									className="flex-1"
								>
									Cancel
								</Button>
							)}
							<Button
								onClick={handleSignUp}
								className="flex-1"
								disabled={!view.submitEnabled}
							>
								{view.submitLabel}
							</Button>
						</div>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
