"use client";

import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { SectionBoundary } from "@/components/error-boundaries";
import { CoverageSection } from "@/components/student/coverage-section";
import { ReadOnlyScheduleCalendar } from "@/components/student/read-only-schedule-calendar";

export default function StudentSchedulePage() {
	const date = z.iso.date().safeParse(useSearchParams().get("date")).data;

	return (
		<>
			<SectionBoundary content="shift coverage">
				<CoverageSection />
			</SectionBoundary>
			<SectionBoundary key={date} content="the schedule">
				<ReadOnlyScheduleCalendar linkedDate={date} />
			</SectionBoundary>
		</>
	);
}
