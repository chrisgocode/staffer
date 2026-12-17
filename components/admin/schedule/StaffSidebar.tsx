import { StaffFocus } from "./StaffFocus";
import { useContext, useState } from "react";
import { rosterHours } from "@/lib/people-view";
import { GripVertical, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { testIds } from "@/lib/test-ids";
import type { Shift, StaffMember } from "@/lib/types";

interface StaffSidebarProps {
	comparisons: ReadonlyMap<string, string>;
	roster: StaffMember[];
	staffMembers: StaffMember[];
	shifts: Shift[];
	onPointerDown?: (e: React.PointerEvent<HTMLElement>, staff: StaffMember) => void;
	onAddShift: (staff: StaffMember) => void;
}

export function StaffSidebar({
	roster,
	comparisons,
	staffMembers,
	shifts,
	onPointerDown,
	onAddShift,
}: StaffSidebarProps) {
	const focus = useContext(StaffFocus);
	const [order, setOrder] = useState("name");
	const { rows, median, maximum } = rosterHours(roster, shifts, order);
	const visible = rows.filter(({ member }) => staffMembers.includes(member));

	return (
		<div className="flex min-h-0 flex-col gap-2">
			<div className="flex items-center justify-between text-xs">
				<h3 className="font-semibold">Student Staff ({visible.length})</h3>
				<select
					aria-label="Order staff"
					className="max-w-28 rounded-md border bg-surface p-1.5"
					value={order}
					onChange={(e) => setOrder(e.target.value)}
				>
					<option value="name">Name</option>
					<option value="hours">Fewest hours</option>
					<option value="unscheduled">Unscheduled</option>
				</select>
			</div>
			<div className="min-h-0 overflow-y-auto overscroll-contain divide-y">
				{!visible.length && (
					<output className="text-sm text-muted-foreground">No unscheduled staff</output>
				)}
				{visible.map(({ member: staff, hours }) => {
					return (
						<div
							key={staff._id}
							data-testid={testIds.staffMember}

							title={comparisons.get(staff._id) ?? staff.name}
							className="flex touch-none select-none items-center gap-1 rounded-md py-1 cursor-grab active:cursor-grabbing hover:bg-muted"
						>
							<button
								type="button"
								aria-pressed={focus?.member?._id === staff._id}
								aria-label={"Highlight " + staff.name}
								data-roster-id={staff._id}
								onPointerDown={(e) => onPointerDown?.(e, staff)}
								onClick={(e) => {
									if (!onPointerDown || e.detail === 0) focus?.select(staff._id);
								}}
								className="flex items-center gap-1 min-w-0 flex-1 h-11 cursor-grab rounded-md px-1 aria-pressed:bg-primary/10 aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-primary"
							>
								<GripVertical className="size-4 text-muted-foreground" />
								<span className={`size-3 rounded-full border-[6px] ${staff.color}`} />
								<div className="min-w-0 flex-1">
									<div className="flex items-center justify-between gap-1 text-[13px] font-medium">
										<span className="truncate">{staff.name}</span>
										<span className="text-xs tabular-nums">{hours}h</span>
									</div>
									<div className="relative my-1 h-1 rounded-md bg-muted">
										<div
											className={`h-full rounded-md border-t-4 ${staff.color}`}
											style={{ width: (hours / maximum) * 100 + "%" }}
										/>
										<span
											className="absolute -top-0.5 h-2 w-px bg-foreground"
											style={{ left: (median / maximum) * 100 + "%" }}
										/>
									</div>
								</div>
							</button>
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
			<p className="text-xs text-muted-foreground">│ Median {median} h</p>
		</div>
	);
}
