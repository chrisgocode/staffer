"use client";

import { useMutation } from "convex/react";
import type React from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import {
	eventFormSubmission,
	eventFormTransition,
	eventFormValuesOf,
	eventFormView,
	initialEventFormState,
} from "@/lib/event-form";
import type { Event } from "@/lib/types";

interface EditEventDialogProps {
	event: Event | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function EditEventDialog({
	event,
	open,
	onOpenChange,
}: EditEventDialogProps) {
	if (!event) return null;

	return (
		<EditEventSession
			key={open ? event._id : "closed"}
			event={event}
			open={open}
			onOpenChange={onOpenChange}
		/>
	);
}

function EditEventSession({
	event,
	open,
	onOpenChange,
}: {
	event: Event;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const updateEvent = useMutation(api.events.updateEvent);

	const [form, dispatch] = useReducer(
		eventFormTransition,
		eventFormValuesOf(event),
		initialEventFormState,
	);

	const view = eventFormView(form);

	const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
		e.preventDefault();

		if (!view.canSubmit) return;

		const submission = eventFormSubmission(form.values);

		if (submission.kind === "invalid") {
			toast.error(submission.message);

			return;
		}

		dispatch({ type: "saveStarted" });

		updateEvent({ eventId: event._id, ...submission.event }).then(
			() => {
				toast.success("Event Updated", {
					description: "The event has been successfully updated",
				});
				dispatch({ type: "saveAccepted" });
				onOpenChange(false);
			},
			(cause: unknown) => {
				toast.error(getConvexErrorMessage(cause, "Failed to update event"));
				dispatch({ type: "saveRejected" });
			},
		);
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (view.canDismiss) onOpenChange(next);
			}}
		>
			<DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>Edit Event</DialogTitle>
					<DialogDescription>Update event details</DialogDescription>
				</DialogHeader>
				<form onSubmit={handleSubmit} className="space-y-4 mt-4">
					<div className="space-y-2">
						<Label htmlFor="edit-title">Event Title</Label>
						<Input
							id="edit-title"
							placeholder="Fall Career Fair"
							value={form.values.title}
							onChange={(e) =>
								dispatch({
									type: "fieldChanged",
									field: "title",
									value: e.target.value,
								})
							}
							required
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="edit-description">Description</Label>
						<Textarea
							id="edit-description"
							placeholder="Describe the event and what volunteers will do..."
							value={form.values.description}
							onChange={(e) =>
								dispatch({
									type: "fieldChanged",
									field: "description",
									value: e.target.value,
								})
							}
							rows={4}
							required
						/>
					</div>
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<div className="space-y-2">
							<Label htmlFor="edit-date">Date</Label>
							<Input
								id="edit-date"
								type="date"
								value={form.values.date}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "date",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="edit-location">Location</Label>
							<Input
								id="edit-location"
								placeholder="Student Union Ballroom"
								value={form.values.location}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "location",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
					</div>
					<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
						<div className="space-y-2">
							<Label htmlFor="edit-startTime">Start Time</Label>
							<Input
								id="edit-startTime"
								type="time"
								value={form.values.startTime}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "startTime",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="edit-endTime">End Time</Label>
							<Input
								id="edit-endTime"
								type="time"
								value={form.values.endTime}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "endTime",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="edit-spotsTotal">Total Spots</Label>
							<Input
								id="edit-spotsTotal"
								type="number"
								min="1"
								placeholder="15"
								value={form.values.spotsTotal}
								onChange={(e) =>
									dispatch({
										type: "fieldChanged",
										field: "spotsTotal",
										value: e.target.value,
									})
								}
								required
							/>
						</div>
					</div>
					<div className="flex gap-3 pt-4">
						<Button type="submit" className="flex-1" disabled={!view.canSubmit}>
							{view.isSaving ? "Saving…" : "Save Changes"}
						</Button>
						<Button
							type="button"
							variant="outline"
							disabled={!view.canDismiss}
							onClick={() => onOpenChange(false)}
						>
							Cancel
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
