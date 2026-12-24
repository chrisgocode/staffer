import { useState } from "react";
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
import { useNow } from "@/hooks/use-now";
import { type DraftSummary, draftBarView, editedByLabel } from "@/lib/schedule-draft";
import { DraftReviewDialog } from "./DraftReviewDialog";

interface DraftBarProps {
	summary: DraftSummary;
	draft: { updatedByName: string; updatedAt: number } | null;
	isSaving: boolean;
	isPublishing: boolean;
	onPublish: () => void;
	onDiscard: () => void;
}

export function DraftBar({
	summary,
	draft,
	isSaving,
	isPublishing,
	onPublish,
	onDiscard,
}: DraftBarProps) {
	const [isReviewing, setIsReviewing] = useState(false);
	const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);
	const now = useNow(30_000);

	const view = draftBarView({
		summary,
		hasDraft: draft !== null,
		isSaving: isSaving || isPublishing,
	});

	if (!draft && !isSaving) return null;

	return (
		<div className="md:sticky md:top-14 md:group-data-[fullscreen=true]/editor:top-0 md:z-20 flex flex-wrap items-center justify-between gap-3 md:gap-2 rounded-lg border border-border bg-surface px-4 py-3 md:px-3 md:py-2">
			<div className="space-y-0.5">
				<div className="flex items-center gap-2 text-sm font-medium text-foreground">
					<span>{view.headline}</span>
					{view.canReview && (
						<>
							<span aria-hidden="true">·</span>
							<Button variant="link" className="h-auto p-0" onClick={() => setIsReviewing(true)}>
								Review
							</Button>
						</>
					)}
				</div>
				<p className="text-xs text-muted-foreground" aria-live="polite">
					{isSaving || !draft
						? "Saving…"
						: editedByLabel({ name: draft.updatedByName, updatedAt: draft.updatedAt }, now)}
				</p>
			</div>
			<div className="flex items-center gap-2">
				<Button
					variant="outline"
					disabled={!view.canDiscard}
					onClick={() => setIsConfirmingDiscard(true)}
				>
					Discard draft
				</Button>
				<Button disabled={!view.canPublish} onClick={onPublish}>
					{isPublishing ? "Publishing..." : "Publish"}
				</Button>
			</div>

			<DraftReviewDialog
				summary={summary}
				isOpen={isReviewing}
				onClose={() => setIsReviewing(false)}
			/>

			<AlertDialog open={isConfirmingDiscard} onOpenChange={setIsConfirmingDiscard}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Discard this draft?</AlertDialogTitle>
						<AlertDialogDescription>
							Every unpublished change is thrown away and the schedule goes back to what students
							see now.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep editing</AlertDialogCancel>
						<AlertDialogAction onClick={onDiscard}>Discard draft</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
