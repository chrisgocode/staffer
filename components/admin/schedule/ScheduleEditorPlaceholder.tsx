"use client";

import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StaffSearch } from "./StaffSearch";
import { Card } from "@/components/ui/card";
import { ScheduleHeader } from "./ScheduleHeader";
import { cn } from "@/lib/utils";
import { WEEKDAYS } from "@/lib/people-view";
import { formatTime } from "@/lib/date-utils";
import { daysOfWeek, timeSlots } from "@/lib/schedule-utils";
import type { ScheduleEditorView } from "@/lib/schedule-editor-view";

type PlaceholderView = Exclude<ScheduleEditorView, { status: "ready" }>;

export function ScheduleEditorPlaceholder({ view }: { view: PlaceholderView }) {
	if (view.status === "loading") return <EditorSkeleton />;

	return (
		<div className="w-full h-full bg-background p-6 flex items-center justify-center">
			<div className="max-w-md text-center space-y-2">
				<h2 className="text-2xl font-semibold text-foreground">{view.heading}</h2>
				<p className="text-muted-foreground">{view.message}</p>
			</div>
		</div>
	);
}

export function EditorSkeleton() {
	return (
		<LoadingRegion className="min-h-0 w-full min-w-0 flex-1 bg-background">
			<Card className="md:has-[[data-week-editor]]:h-full w-full min-w-0 border-border py-0 max-md:border-0 max-md:bg-transparent max-md:shadow-none">
				<div className="min-w-0 space-y-4 md:flex md:min-h-0 md:flex-1 md:flex-col md:p-4">
					<ScheduleHeader
						selectedSemester=""
						semesters={[]}
						onSemesterChange={() => undefined}
						note="The weekly pattern that repeats all semester."
						controls={["semesterPicker"]}
						isLocked
					/>
					<div className="space-y-4 md:hidden">
						<div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
							{["People", "Day", "Coverage"].map((view) => (
								<span
									key={view}
									className={cn(
										"grid h-11 place-items-center rounded-md text-sm font-medium",
										view === "People" ? "bg-background shadow-sm" : "text-muted-foreground",
									)}
								>
									{view}
								</span>
							))}
						</div>
						<StaffSearch value="" />
						<ul className="space-y-3">
							<li>
								<section className="overflow-hidden rounded-xl border bg-surface">
									<header className="flex items-center gap-3 px-4 pt-3">
										<Skeleton className="size-3 rounded-full" />
										<Skeleton className="h-6 grow" />
										<Skeleton className="h-5 w-10" />
										<Button variant="outline" size="icon" className="size-11 shrink-0">
											<Plus className="size-4" />
										</Button>
									</header>
									<div className="mx-4 mt-2 grid grid-cols-5 gap-1">
										{WEEKDAYS.map((day) => (
											<div
												key={day}
												className="grid h-11 justify-items-center rounded-md bg-muted py-1 text-xs text-muted-foreground"
											>
												{day}
												<Skeleton className="h-3 w-6" />
											</div>
										))}
									</div>
									<div className="mt-2 border-t">
										<div className="flex min-h-11 items-center gap-3 px-4">
											<Skeleton className="h-5 w-9" />
											<Skeleton className="h-5 w-40" />
										</div>
									</div>
								</section>
							</li>
						</ul>
					</div>
					<div
						data-week-editor=""
						className="hidden min-h-0 min-w-0 flex-1 grid-cols-[15rem_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-4 md:grid"
					>
						<div className="space-y-3">
							<StaffSearch value="" />
							<h3 className="text-xs font-semibold">Student Staff</h3>
							{WEEKDAYS.map((row) => (
								<Skeleton key={row} className="h-11 w-full" />
							))}
						</div>
						<CalendarSkeleton />
					</div>
				</div>
			</Card>
		</LoadingRegion>
	);
}

export function CalendarSkeleton() {
	return (
		<div aria-hidden className="min-h-0 flex-1 overflow-hidden rounded-lg border bg-surface">
			<div className="grid grid-cols-[4.75rem_repeat(5,1fr)] border-b bg-muted text-center text-sm font-semibold">
				<span />
				{daysOfWeek.map((day) => (
					<span key={day} className="border-l py-3">
						{day}
					</span>
				))}
			</div>
			{timeSlots.map((time) => (
				<div
					key={time}
					className="h-16 border-b px-2 text-right text-xs leading-5 text-muted-foreground"
				>
					<span className="block w-15">{formatTime(time)}</span>
				</div>
			))}
		</div>
	);
}
