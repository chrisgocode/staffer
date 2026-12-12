import { ScheduleSkeleton } from "@/components/loading-states";
import type { ScheduleEditorView } from "@/lib/schedule-editor-view";

type PlaceholderView = Exclude<ScheduleEditorView, { status: "ready" }>;

export function ScheduleEditorPlaceholder({ view }: { view: PlaceholderView }) {
	if (view.status === "loading") return <ScheduleSkeleton editor />;

	return (
		<div className="w-full h-full bg-background p-6 flex items-center justify-center">
			<div className="max-w-md text-center space-y-2">
				<h2 className="text-2xl font-semibold text-foreground">
					{view.heading}
				</h2>
				<p className="text-muted-foreground">{view.message}</p>
			</div>
		</div>
	);
}
