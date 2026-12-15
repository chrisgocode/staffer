"use client";

import { Clock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	type DayPreference,
	withFullDayToggled,
	withTimeBlockAdded,
	withTimeBlockChanged,
	withTimeBlockRemoved,
} from "@/lib/schedule-preferences";

export function DayPreferenceEditor({
	label,
	preference,
	onChange,
}: {
	label: string;
	preference: DayPreference;
	onChange: (change: (day: DayPreference) => DayPreference) => void;
}) {
	return (
		<Card className="border-primary/50 p-4">
			<div className="space-y-4">
				<div className="flex items-center justify-between pb-4 border-b">
					<div>
						<h3 className="font-semibold text-xl">
							{label}
						</h3>
						<p className="text-sm text-muted-foreground">
							Set your availability preferences
						</p>
					</div>
					<Clock className="h-5 w-5 text-muted-foreground" />
				</div>

				<div className="flex items-center justify-between py-3 px-4 bg-muted/50 rounded-lg">
					<div className="flex-1">
						<Label className="text-sm font-medium">
							Mark entire day as unavailable
						</Label>
						<p className="text-xs text-muted-foreground mt-1">
							Toggle this if you don&apos;t want to work at all on
							this day
						</p>
					</div>
					<button
						type="button"
						aria-label="Mark entire day as unavailable"
						aria-pressed={
							preference.isFullDayOff
						}
						onClick={() => onChange(withFullDayToggled)}
						className="relative inline-flex h-11 w-14 items-center justify-center"
					>
						<span
							className={`relative inline-block h-6 w-11 rounded-full transition-colors ${
								preference.isFullDayOff ? "bg-warn" : "bg-muted"
							}`}
						>
							<span
								className={`absolute top-1 left-0 inline-block h-4 w-4 transform rounded-full bg-surface transition-transform ${
									preference.isFullDayOff ? "translate-x-6" : "translate-x-1"
								}`}
							/>
						</span>
					</button>
				</div>

				{!preference.isFullDayOff && (
					<div className="space-y-3">
						<div className="flex items-center justify-between">
							<Label className="text-sm font-medium">
								Specific unavailable times
							</Label>
							<Button
								variant="outline"
								onClick={() => onChange(withTimeBlockAdded)}
							>
								Add block
							</Button>
						</div>

						{preference.timeBlocks.length ===
						0 ? (
							<div className="text-center py-8 text-sm text-muted-foreground border-2 border-dashed rounded-lg">
								No time blocks set. Click &quot;Add Block&quot; to
								mark specific unavailable hours.
							</div>
						) : (
							<div className="space-y-2">
								{preference.timeBlocks.map(
									(block, index) => (
										<div
											// oxlint-disable-next-line react/no-array-index-key
											key={index}
											className="flex items-center gap-2 rounded-lg border bg-muted/30 p-2"
										>
											<div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
												<Input
													type="time"
													aria-label={`Block ${index + 1} from`}
													value={block.start}
													onChange={(e) =>
														onChange((day) =>
															withTimeBlockChanged(day, index, {
																start: e.target.value,
															}),
														)
													}
													className="min-w-0"
												/>
												<span className="text-sm text-muted-foreground">
													to
												</span>
												<Input
													type="time"
													aria-label={`Block ${index + 1} until`}
													value={block.end}
													onChange={(e) =>
														onChange((day) =>
															withTimeBlockChanged(day, index, {
																end: e.target.value,
															}),
														)
													}
													className="min-w-0"
												/>
											</div>
											<Button
												variant="ghost"
												size="icon"
												onClick={() =>
													onChange((day) =>
														withTimeBlockRemoved(day, index),
													)
												}
												aria-label="Remove time block"
											>
												<Trash2 className="h-4 w-4" />
											</Button>
										</div>
									),
								)}
							</div>
						)}
					</div>
				)}
			</div>
		</Card>
	);
}
