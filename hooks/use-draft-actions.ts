import type { ReactMutation } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import type { api } from "@/convex/_generated/api";
import { getConvexErrorMessage } from "@/lib/convex-error";

export function useDraftActions({
	semester,
	publishDraft,
	discardDraft,
}: {
	semester: string;
	publishDraft: ReactMutation<typeof api.schedule.drafts.publishScheduleDraft>;
	discardDraft: ReactMutation<typeof api.schedule.drafts.discardScheduleDraft>;
}) {
	const [isPublishing, setIsPublishing] = useState(false);

	const publish = async () => {
		if (isPublishing) return;

		setIsPublishing(true);

		try {
			await publishDraft({ semester });
			toast.success("Schedule published", { description: "Students can see it now." });
		} catch (error) {
			console.error("Failed to publish schedule:", error);
			toast.error(getConvexErrorMessage(error, "Failed to publish schedule"));
		} finally {
			setIsPublishing(false);
		}
	};

	const discard = async () => {
		try {
			await discardDraft({ semester });
			toast.success("Draft discarded");
		} catch (error) {
			console.error("Failed to discard draft:", error);
			toast.error("Failed to discard draft");
		}
	};

	return { isPublishing, publish, discard };
}
