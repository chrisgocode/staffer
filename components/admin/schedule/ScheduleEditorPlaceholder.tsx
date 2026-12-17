"use client";

import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StaffSearch } from "./StaffSearch";
import { Card } from "@/components/ui/card";
import { useRef } from "react";
import { ScheduleHeader } from "./ScheduleHeader";
import { ScheduleGrid } from "./ScheduleGrid";
import { cn } from "@/lib/utils";
import { WEEKDAYS } from "@/lib/people-view";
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
	const containerRef = useRef<HTMLDivElement>(null);

	return (
		<LoadingRegion className="w-full min-w-0 bg-background">
			<Card className="w-full min-w-0 border-border py-0 max-md:border-0 max-md:bg-transparent max-md:shadow-none">
				<div className="min-w-0 space-y-4 md:p-4">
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
											<div key={day} className="grid h-11 justify-items-center rounded-md bg-muted py-1 text-xs text-muted-foreground">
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
					<div className="hidden items-center gap-3 md:flex">
						<div className="w-64"><StaffSearch value="" /></div>
						<Button variant="outline">Hide staff</Button>
					</div>
					<div className="hidden min-w-0 grid-cols-1 gap-4 md:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
						<div className="space-y-2">
							<h3 className="mb-3 text-sm font-semibold">Student Staff</h3>
							<div className="pr-2">
								<div className="flex items-center gap-2 rounded-lg border p-3">
									<Skeleton className="size-4" />
									<div className="grow">
										<Skeleton className="h-5 w-4/5" />
										<Skeleton className="h-4 w-1/2" />
									</div>
									<Skeleton className="size-9" />
								</div>
							</div>
						</div>
						<ScheduleGrid onOpen={() => undefined}
							containerRef={containerRef}
							shifts={[]}
							dropPreview={null}
							movingShift={null}
							draggingShift={null}
							tempShift={null}
							blockedRanges={null}
							onShiftPointerDown={() => undefined}
							onResizePointerDown={() => undefined}
						/>
					</div>
				</div>
			</Card>
		</LoadingRegion>
	);
}
