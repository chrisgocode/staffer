import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { type DraftSummary, reviewLine } from "@/lib/schedule-draft";

function ChangeSection({
	title,
	lines,
}: {
	title: string;
	lines: string[];
}) {
	if (lines.length === 0) return null;

	return (
		<section className="space-y-1">
			<h3 className="text-sm font-semibold text-foreground">
				{title} ({lines.length})
			</h3>
			<ul className="space-y-1 text-sm text-muted-foreground">
				{lines.map((line) => (
					<li key={line}>{line}</li>
				))}
			</ul>
		</section>
	);
}

export function DraftReviewDialog({
	summary,
	isOpen,
	onClose,
}: {
	summary: DraftSummary;
	isOpen: boolean;
	onClose: () => void;
}) {
	return (
		<Dialog open={isOpen} onOpenChange={onClose}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Review unpublished changes</DialogTitle>
					<DialogDescription>
						This is what students will see once you publish.
					</DialogDescription>
				</DialogHeader>
				<div className="max-h-[60vh] space-y-4 overflow-y-auto">
					<ChangeSection title="Added" lines={summary.added.map((shift) => reviewLine(shift))} />
					<ChangeSection
						title="Changed"
						lines={summary.changed.map(
							({ before, after }) => `${reviewLine(before)} → ${reviewLine(after)}`,
						)}
					/>
					<ChangeSection title="Removed" lines={summary.removed.map((shift) => reviewLine(shift))} />
				</div>
			</DialogContent>
		</Dialog>
	);
}
