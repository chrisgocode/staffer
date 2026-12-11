"use client";

import { useMutation, useQuery } from "convex/react";
import { Calendar, Clock, MapPin, Users } from "lucide-react";
import { useReducer } from "react";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useTodayInNewYork } from "@/hooks/use-today-in-new-york";
import { eventPhase } from "@/lib/event-phase";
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
import { AvailabilityForm, EventRoster, YourSignup } from "./event-signup-sections";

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

	const userSignups = useQuery(api.signups.getUserSignups, hasActiveAccess ? {} : "skip");

	const eventSignups = useQuery(
		api.signups.getPublicEventSignups,
		event && hasActiveAccess ? { eventId: event._id } : "skip",
	);

	return {
		user,
		userSignups,
		eventSignups: eventSignups ?? [],
	};
}

export function EventDetailDialog({ event, open, onOpenChange }: EventDetailDialogProps) {
	const { user, userSignups, eventSignups } = useEventSignups(event);
	const addSignup = useMutation(api.signups.signupForEvent);
	const updateSignup = useMutation(api.signups.editSignupEvent);
	const deleteSignup = useMutation(api.signups.cancelSignup);

	const [dialog, dispatch] = useReducer(
		eventDialogTransition,
		undefined,
		initialEventDialogState,
	);

	const today = useTodayInNewYork();

	if (!event || !userSignups) return null;
	const past = eventPhase(event, today) === "past";

	const existingSignup = userSignups.find((signup) => signup.eventId === event._id);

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
				signupTimeslots:
					existingSignup.timeslots.length === 1 &&
					existingSignup.timeslots[0].startTime === event.startTime &&
					existingSignup.timeslots[0].endTime === event.endTime
						? []
						: existingSignup.timeslots,
			});
		}
	};

	const handleSignUp = () => {
		if (!user) return;

		const submission = eventDialogSubmission(dialog, viewer, event);

		if (!submission) return;

		if (submission.kind === "blocked") {
			const { title, description } = submissionProblemToast[submission.problem];

			toast.error(title, { description });

			return;
		}

		dispatch({ type: "saveStarted" });

		const request =
			submission.kind === "update" && existingSignup
				? updateSignup({
						signupId: existingSignup._id,
						timeslots: submission.timeslots,
					}).then(() => {
						return toast.success("Signup Updated");
					})
				: addSignup({ eventId: event._id, timeslots: submission.timeslots }).then(
						(signupId) => {
							return toast.success("Pending approval", {
								description: event.title,
								duration: 8000,
								position: "top-center",
								style: {
									background: "var(--surface)",
									color: "var(--fg)",
									borderColor: "var(--line)",
								},
								actionButtonStyle: { minHeight: 44, minWidth: 44 },
								action: {
									label: "Undo",
									onClick: () => {
										deleteSignup({ signupId }).then(
											() => toast.success("Signup cancelled"),
											(cause: unknown) =>
												toast.error(
													getConvexErrorMessage(cause, "Failed to cancel signup"),
												),
										);
									},
								},
							});
						},
					);

		request.then(
			() => {
				dispatch({ type: "submitted" });
				onOpenChange(false);
			},
			(cause: unknown) => {
				dispatch({ type: "saveRejected" });
				toast.error(getConvexErrorMessage(cause, "Failed to save signup"));
			},
		);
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
		<ResponsiveSheet
			open={open}
			onOpenChange={onOpenChange}
			title={event.title}
			footer={
				view.showsAvailabilityForm && (
					<div className="flex flex-wrap gap-2">
						{view.showsBack && (
							<Button
								variant="outline"
								disabled={dialog.saving}
								onClick={() => dispatch({ type: "backPressed" })}
							>
								Cancel
							</Button>
						)}
						<Button
							onClick={handleSignUp}
							className="grow whitespace-normal"
							disabled={past || !view.submitEnabled}
						>
							{past ? "This event has ended" : view.submitLabel}
						</Button>
					</div>
				)
			}
		>
			<div className="space-y-3">
				<div className="flex items-center gap-2 text-sm">
					<Calendar className="h-4 w-4 text-muted-foreground" />
					<span>{formatDate(event.date)}</span>
				</div>
				<div className="flex items-center gap-2 text-sm">
					<Clock className="h-4 w-4 text-muted-foreground" />
					<span>{formatTimeRange(event.startTime, event.endTime)}</span>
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

				{view.showsAvailabilityForm && (
					<AvailabilityForm
						specific={dialog.specific}
						view={view}
						event={event}
						timeslots={dialog.timeslots}
						dispatch={dispatch}
					/>
				)}

				{existingSignup && view.showsSignupSummary && (
					<YourSignup
						disabled={past}
						signup={existingSignup}
						view={view}
						onEdit={handleEditSignup}
						onCancel={handleCancelSignup}
					/>
				)}

				{past && <p>This event has ended.</p>}
				{event.description && (
					<p className="whitespace-pre-wrap text-sm text-muted-foreground">
						{event.description}
					</p>
				)}
				<details>
					<summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
						Roster ({eventSignups.length})
					</summary>
					<EventRoster signups={eventSignups} currentUserId={user?._id} />
				</details>
			</div>
		</ResponsiveSheet>
	);
}
