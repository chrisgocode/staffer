import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ManagedEventsHeader({ onCreate }: { onCreate?: () => void }) {
	return (
		<div className="flex items-center justify-between gap-4">
			<p className="text-muted-foreground">
				Manage Newbury Center events and review student staff signups
			</p>
			<Button
				onClick={onCreate}
				className="size-11 shrink-0 p-0 lg:w-auto lg:px-4"
				aria-label="Create new event"
			>
				<Plus className="h-4 w-4" />
				<span className="hidden lg:inline">Create New Event</span>
			</Button>
		</div>
	);
}
