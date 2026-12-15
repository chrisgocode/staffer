import { GripVertical, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { testIds } from "@/lib/test-ids";
import type { Shift, StaffMember } from "@/lib/types";

interface StaffSidebarProps {
	comparisons: ReadonlyMap<string, string>;
	staffMembers: StaffMember[];
	shifts: Shift[];
	onPointerDown: (e: React.PointerEvent<HTMLElement>, staff: StaffMember) => void;
	onAddShift: (staff: StaffMember) => void;
}

function calculateStaffHours(userId: string, shifts: Shift[]): number {
	const staffShifts = shifts.filter((shift) => shift.userId === userId);

	let totalHours = 0;

	for (const shift of staffShifts) {
		const startParts = shift.startTime.split(":");

		if (startParts.length !== 2) {
			console.warn(`Invalid startTime format for shift: ${shift.startTime}`);
			continue;
		}

		const startHour = Number(startParts[0]);
		const startMin = Number(startParts[1]);

		if (!Number.isFinite(startHour) || !Number.isFinite(startMin)) {
			console.warn(`Invalid startTime numbers for shift: ${shift.startTime}`);
			continue;
		}

		const endParts = shift.endTime.split(":");

		if (endParts.length !== 2) {
			console.warn(`Invalid endTime format for shift: ${shift.endTime}`);
			continue;
		}

		const endHour = Number(endParts[0]);
		const endMin = Number(endParts[1]);

		if (!Number.isFinite(endHour) || !Number.isFinite(endMin)) {
			console.warn(`Invalid endTime numbers for shift: ${shift.endTime}`);
			continue;
		}

		const startMinutes = startHour * 60 + startMin;
		let endMinutes = endHour * 60 + endMin;

		if (endMinutes <= startMinutes) {
			endMinutes += 24 * 60;
		}

		const hours = (endMinutes - startMinutes) / 60;
		totalHours += hours;
	}

	return totalHours;
}

export function StaffSidebar({
	comparisons,
	staffMembers,
	shifts,
	onPointerDown,
	onAddShift,
}: StaffSidebarProps) {
	return (
		<div className="space-y-2">
			<h3 className="text-sm font-semibold text-foreground mb-3">
				Student Staff ({staffMembers.length})
			</h3>
			<div className="space-y-2 max-h-[600px] overflow-y-auto pr-2">
				{staffMembers.map((staff) => {
					const hours = calculateStaffHours(staff._id, shifts);

					return (
						<div
							key={staff._id}
							data-testid={testIds.staffMember}
							onPointerDown={(e) => onPointerDown(e, staff)}
							className={`flex touch-none select-none items-center gap-2 p-3 rounded-lg border ${staff.color} cursor-grab active:cursor-grabbing motion-safe:hover:scale-[1.02] motion-safe:transition-transform`}
						>
							<GripVertical className="h-4 w-4 text-muted-foreground" />
							<div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
								<div className="text-sm font-medium">{staff.name}</div>
								<div className="text-xs text-muted-foreground">
									{hours === 0
										? "No shifts"
										: `${hours} hour${hours !== 1 ? "s" : ""}`}
								</div>
								{comparisons.has(staff._id) && (
									<p className="text-xs text-muted-foreground">{comparisons.get(staff._id)}</p>
								)}
							</div>
							<Button
								variant="ghost"
								size="icon"
								className="size-11 shrink-0"
								aria-label={`Add a shift for ${staff.name}`}
								onPointerDown={(e) => e.stopPropagation()}
								onClick={() => onAddShift(staff)}
							>
								<Plus className="size-4" />
							</Button>
						</div>
					);
				})}
			</div>
		</div>
	);
}
