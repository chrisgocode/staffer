"use client";

import { coverage } from "@/lib/coverage";
import { formatTime } from "@/lib/date-utils";
import { WEEKDAYS } from "@/lib/people-view";
import type { Shift } from "@/lib/types";
import { cn } from "@/lib/utils";

const SHADES = [
	"bg-danger-soft text-danger font-semibold",
	"bg-primary/15 text-fg",
	"bg-primary/40 text-fg",
	"bg-primary text-primary-foreground",
];

export function CoverageHeat({
	shifts,
	onPick,
}: {
	shifts: Shift[];
	onPick: (day: number, time: string, count: number) => void;
}) {
	const rows = coverage(shifts);

	return (
		<div className="space-y-3">
			<p className="text-sm text-muted-foreground">
				Students on shift each half hour. Tap a cell to open that time in Day lanes.
			</p>

			<ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legend">
				<li className="flex items-center gap-1.5">
					<span className={cn("size-3 rounded-sm", SHADES[0])} />
					No one
				</li>
				<li className="flex items-center gap-1.5">
					<span className={cn("size-3 rounded-sm", SHADES[1])} />1
				</li>
				<li className="flex items-center gap-1.5">
					<span className={cn("size-3 rounded-sm", SHADES[2])} />2
				</li>
				<li className="flex items-center gap-1.5">
					<span className={cn("size-3 rounded-sm", SHADES[3])} />3 or more
				</li>
			</ul>

			<table className="w-full table-fixed border-separate border-spacing-1 text-xs">
				<caption className="sr-only">Coverage by half hour, Monday to Friday</caption>
				<thead>
					<tr>
						<th scope="col" className="w-14">
							<span className="sr-only">Time</span>
						</th>
						{WEEKDAYS.map((name) => (
							<th key={name} scope="col" className="font-semibold">
								{name}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<tr key={row.time}>
							<th scope="row" className="pr-1 text-right font-normal text-muted-foreground">
								{row.time.endsWith(":00") ? formatTime(row.time).replace(":00", "") : ""}
							</th>
							{row.cells.map((cell) => (
								<td key={cell.day} className="p-0">
									<button
										type="button"
										onClick={() => onPick(cell.day, row.time, cell.count)}
										className={cn(
											"h-11 w-full rounded-md tabular-nums",
											SHADES[Math.min(cell.count, SHADES.length - 1)],
											cell.zero && "ring-1 ring-danger/40 ring-inset",
										)}
									>
										<span className="sr-only">
											{WEEKDAYS[cell.day]} {formatTime(row.time)},{" "}
										</span>
										{cell.count}
										<span className="sr-only"> scheduled</span>
									</button>
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
