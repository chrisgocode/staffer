import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatTimeRange } from "@/lib/date-utils";
import { lostAccessNote, peopleRows, WEEKDAYS } from "@/lib/people-view";
import type { Shift, StaffMember } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PeopleView({
	comparisons,
	staffMembers,
	shifts,
	onOpenShift,
	onAddShift,
}: {
	comparisons: ReadonlyMap<string, string>;
	staffMembers: StaffMember[];
	shifts: Shift[];
	onOpenShift: (shift: Shift) => void;
	onAddShift: (staffMember: StaffMember) => void;
}) {
	if (staffMembers.length === 0) {
		return (
			<p className="rounded-xl border bg-surface p-6 text-center text-sm text-muted-foreground">
				No student staff yet. Grant students access from People to schedule them.
			</p>
		);
	}

	return (
		<ul className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))] items-start">
			{peopleRows(staffMembers, shifts).map((row) => (
				<li key={row._id}>
					<section aria-label={row.name} className="overflow-hidden rounded-xl border bg-surface">
						<header className="flex items-center gap-3 px-4 pt-3">
							<span className={cn("size-3 shrink-0 rounded-full border", row.color)} aria-hidden />
							<h3 className="min-w-0 grow [overflow-wrap:anywhere] font-semibold">{row.name}</h3>
							<span className="shrink-0 whitespace-nowrap text-sm tabular-nums text-muted-foreground">
								{row.weeklyHours}
							</span>
							{!row.lostAccess && (
								<Button
									variant="outline"
									size="icon"
									className="size-11 shrink-0"
									aria-label={`Add a shift for ${row.name}`}
									onClick={() => onAddShift(row)}
								>
									<Plus className="size-4" />
								</Button>
							)}
						</header>
						{row.lostAccess && (
							<p className="mx-4 mt-1 text-sm text-warn">{lostAccessNote(row.name)}</p>
						)}
						{comparisons.has(row._id) && (
							<p className="mx-4 text-xs text-muted-foreground">{comparisons.get(row._id)}</p>
						)}
						<dl className="mx-4 mt-2 grid grid-cols-5 gap-1 text-center">
							{row.days.map(({ day, hours }) => (
								<div
									key={day}
									className={cn(
										"flex flex-col rounded-md py-1",
										hours ? "bg-accent-soft" : "bg-muted",
									)}
								>
									<dt className="text-xs text-muted-foreground">{day}</dt>
									<dd className="text-sm font-medium tabular-nums">{hours ?? "–"}</dd>
								</div>
							))}
						</dl>
						{row.shifts.length === 0 ? (
							<p className="px-4 py-3 text-sm text-muted-foreground">No shifts yet</p>
						) : (
							<ul className="mt-2 divide-y border-t">
								{row.shifts.map((shift) => (
									<li key={shift._id}>
										<button
											type="button"
											onClick={() => onOpenShift(shift)}
											className="flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm hover:bg-muted/50"
										>
											<span className="w-9 font-medium">{WEEKDAYS[shift.dayOfWeek]}</span>
											<span className="tabular-nums">
												{formatTimeRange(shift.startTime, shift.endTime)}
											</span>
										</button>
									</li>
								))}
							</ul>
						)}
					</section>
				</li>
			))}
		</ul>
	);
}
