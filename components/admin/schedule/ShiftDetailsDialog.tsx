import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import type { Shift } from "@/lib/types";
import { formatTime } from "@/lib/date-utils";

interface ShiftDetailsDialogProps {
	shift: Shift | null;
	isOpen: boolean;
	onClose: () => void;
	onDelete?: (shift: Shift) => void;
}

const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export function ShiftDetailsDialog({
	shift,
	isOpen,
	onClose,
	onDelete,
}: ShiftDetailsDialogProps) {
	return (
		<Dialog open={isOpen} onOpenChange={onClose}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Shift Details</DialogTitle>
				</DialogHeader>
				{!shift ? (
					<div className="flex items-center justify-center py-8">
						<Spinner className="size-6" />
					</div>
				) : (
					<div className="space-y-4">
						<div>
							<p className="text-sm font-medium text-muted-foreground">
								Staff Member
							</p>
							<p className="text-xl font-semibold">{shift.userName}</p>
						</div>
						<div>
							<p className="text-sm font-medium text-muted-foreground">
								Day
							</p>
							<p className="text-base">
								{Number.isInteger(shift.dayOfWeek) &&
								shift.dayOfWeek >= 0 &&
								shift.dayOfWeek < dayNames.length
									? dayNames[shift.dayOfWeek]
									: "Unknown day"}
							</p>
						</div>
						<div className="grid grid-cols-2 gap-4">
							<div>
								<p className="text-sm font-medium text-muted-foreground">
									Start Time
								</p>
								<p className="text-base">{formatTime(shift.startTime)}</p>
							</div>
							<div>
								<p className="text-sm font-medium text-muted-foreground">
									End Time
								</p>
								<p className="text-base">{formatTime(shift.endTime)}</p>
							</div>
						</div>
						<div>
							<p className="text-sm font-medium text-muted-foreground">
								Duration
							</p>
							<p className="text-base">
								{calculateDuration(shift.startTime, shift.endTime)}
							</p>
						</div>
						{onDelete && (
							<DialogFooter>
								<Button variant="destructive" onClick={() => onDelete(shift)}>
									Delete shift
								</Button>
							</DialogFooter>
						)}
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}

const HOURS_AND_MINUTES = /^\d{1,2}:\d{2}$/;

const MINUTES_PER_DAY = 24 * 60;

function minutesOfDay(time: string) {
	const [hours, minutes] = time.split(":").map(Number);

	return hours * 60 + minutes;
}

function countOf(count: number, unit: string) {
	return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

function calculateDuration(startTime: string, endTime: string): string {
	if (!HOURS_AND_MINUTES.test(startTime) || !HOURS_AND_MINUTES.test(endTime)) {
		return "Invalid time";
	}

	const sameDayMinutes = minutesOfDay(endTime) - minutesOfDay(startTime);

	const durationMinutes =
		sameDayMinutes > 0 ? sameDayMinutes : sameDayMinutes + MINUTES_PER_DAY;

	const hours = Math.floor(durationMinutes / 60);
	const minutes = durationMinutes % 60;

	return [
		...(hours > 0 ? [countOf(hours, "hour")] : []),
		...(minutes > 0 ? [countOf(minutes, "minute")] : []),
	].join(" ");
}
