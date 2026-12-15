import { format } from "date-fns";
import { Edit, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatTimeRange, parseLocalDate } from "@/lib/date-utils";
import { eventNumbers } from "@/lib/event-list";
import type { Event, EventSignup } from "@/lib/types";

export function EventHeader({
	event,
	signups,
	onEdit,
	onDelete,
}: {
	event: Event;
	signups: EventSignup[];
	onEdit: () => void;
	onDelete: () => void;
}) {
	return (
		<header className="space-y-4">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 [overflow-wrap:anywhere]">
					<h2 className="text-xl font-semibold tracking-tight">{event.title}</h2>
					<p className="mt-1 text-sm text-muted-foreground">
						{format(parseLocalDate(event.date), "EEE, MMM d, yyyy")} ·{" "}
						{formatTimeRange(event.startTime, event.endTime)}
					</p>
					<p className="text-sm text-muted-foreground">{event.location}</p>
				</div>
				<div className="flex shrink-0 gap-2">
					<Button
						variant="outline"
						size="icon"
						className="size-11"
						aria-label="Edit event"
						onClick={onEdit}
					>
						<Edit className="h-4 w-4" />
					</Button>
					<Button
						variant="outline"
						size="icon"
						className="size-11"
						aria-label="Delete event"
						onClick={onDelete}
					>
						<Trash2 className="h-4 w-4 text-destructive" />
					</Button>
				</div>
			</div>
			<section aria-label="Signup numbers">
				<dl className="grid grid-cols-3 gap-2 sm:gap-3">
					{eventNumbers(event, signups).map(({ label, value }) => (
						<div
							key={label}
							className="flex flex-col-reverse justify-end rounded-xl border bg-surface p-3 sm:p-4"
						>
							<dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
							<dd className="text-2xl font-semibold tabular-nums">{value}</dd>
						</div>
					))}
				</dl>
			</section>
			{event.description && (
				<p className="text-sm text-muted-foreground">{event.description}</p>
			)}
		</header>
	);
}
