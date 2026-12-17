import { useState } from "react";
import { type CoverageSettings, hourlyCoverage } from "@/lib/coverage";
import { formatTime } from "@/lib/date-utils";
import { daysOfWeek, timeSlots } from "@/lib/schedule-utils";
import type { Shift } from "@/lib/types";

const shades = {
	Closed: "bg-muted text-muted-foreground",
	Uncovered: "bg-danger-soft text-danger",
	Staffed: "bg-primary/10 text-primary",
	"Below target": "bg-warn/20 text-foreground",
	Covered: "bg-ok/20 text-foreground",
};

export function useCoverageStrip() {
	const [enabled, toggle] = useState(false);

	const [settings, update] = useState<CoverageSettings>({
		start: "08:00",
		end: "21:00",
		target: 0,
	});

	return { enabled, toggle, settings, update };
}

export function CoverageOptions({ strip }: { strip: ReturnType<typeof useCoverageStrip> }) {
	const { enabled, toggle, settings, update } = strip;

	return (
		<div className="flex flex-wrap items-center gap-3 text-xs">
			<label className="flex items-center gap-2 py-1">
				<input type="checkbox" checked={enabled} onChange={(e) => toggle(e.target.checked)} />
				Hourly coverage
			</label>
			{!enabled && (
				<span className="ml-auto hidden xl:inline text-muted-foreground">
					Alt + drag to copy · Ctrl/⌘ + Z to undo · Esc to cancel
				</span>
			)}
			{enabled && (
				<>
					<label>
						Target{" "}
						<input
							type="number"
							min={1}
							placeholder="Off"
							className="w-16 rounded-md border bg-surface p-1"
							value={settings.target || ""}
							onChange={(e) =>
								update({ ...settings, target: Math.max(0, Math.floor(Number(e.target.value))) })
							}
						/>
					</label>
					{(["start", "end"] as const).map((field) => (
						<label key={field}>
							{field === "start" ? "Open" : "Close"}{" "}
							<select
								className="rounded-md border bg-surface p-1"
								value={settings[field]}
								onChange={(e) => update({ ...settings, [field]: e.target.value })}
							>
								{[...timeSlots, "21:00"]
									.values()
									.filter((t) => (field === "start" ? t < settings.end : t > settings.start))
									.map((t) => (
										<option key={t} value={t}>
											{formatTime(t)}
										</option>
									))
									.toArray()}
							</select>
						</label>
					))}
					<span className="text-muted-foreground">
						Lowest staff count per hour · Select a count to check availability
					</span>
				</>
			)}
		</div>
	);
}

export type PickCoverage = (day: number, time: string, count: number) => void;

export function CoverageStrip({
	shifts,
	day,
	settings,
	pick,
}: {
	shifts: Shift[];
	day: number;
	settings: CoverageSettings;
	pick: PickCoverage;
}) {
	return (
		<div className="grid grid-cols-7 gap-px px-1 pb-1">
			{hourlyCoverage(shifts, day, settings).map((cell) => {
				const label = [
					daysOfWeek[day],
					formatTime(cell.time),
					cell.status,
					cell.count + " scheduled",
				].join(", ");

				return (
					<button
						type="button"
						className={
							"h-6 rounded-sm text-[11px] font-semibold tabular-nums hover:ring-1 hover:ring-primary " +
							shades[cell.status]
						}
						aria-label={label}
						title={label}
						key={cell.hour}
						disabled={cell.status === "Closed"}
						onClick={() => pick(day, cell.time, cell.count)}
					>
						{cell.status === "Closed" ? "–" : cell.count}
					</button>
				);
			})}
		</div>
	);
}
