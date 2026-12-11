import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getConvexErrorMessage } from "@/lib/convex-error";
import { removalWording } from "@/lib/signup-removal";
import type { EventSignup } from "@/lib/types";

export function useEventManagement(eventId: Id<"events"> | undefined) {
	const router = useRouter();

	const [signupToRemove, setSignupToRemove] = useState<EventSignup | null>(
		null,
	);

	const [showDeleteDialog, setShowDeleteDialog] = useState(false);

	const updateSignupStatus = useMutation(api.signups.confirmSignup);
	const removeStudentFromEvent = useMutation(api.events.removeStudentFromEvent);
	const deleteEvent = useMutation(api.events.deleteEvent);

	const handleApprove = (signupId: Id<"signups">) => {
		updateSignupStatus({ signupId, confirmed: true }).then(
			() =>
				toast.success("Signup Approved", {
					description: "The student has been scheduled for this event",
				}),
			(cause: unknown) =>
				toast.error(getConvexErrorMessage(cause, "Failed to approve signup")),
		);
	};

	const confirmRemoveStudent = () => {
		if (!eventId || !signupToRemove) return;
		const wording = removalWording(signupToRemove.status);

		removeStudentFromEvent({
			eventId,
			studentId: signupToRemove.studentId,
		}).then(
			() =>
				toast.success(wording.successTitle, {
					description: wording.successDescription,
				}),
			(cause: unknown) =>
				toast.error(getConvexErrorMessage(cause, wording.failureFallback)),
		);
		setSignupToRemove(null);
	};

	const handleDeleteEvent = async () => {
		if (!eventId) return;

		try {
			await deleteEvent({ eventId });
			toast.success("Event Deleted", {
				description: "The event has been successfully deleted",
			});
			router.push("/admin");
		} catch (cause) {
			toast.error(getConvexErrorMessage(cause, "Failed to delete event"));
			setShowDeleteDialog(false);
		}
	};

	return {
		signupToRemove,
		setSignupToRemove,
		showDeleteDialog,
		setShowDeleteDialog,
		handleApprove,
		confirmRemoveStudent,
		handleDeleteEvent,
	};
}
