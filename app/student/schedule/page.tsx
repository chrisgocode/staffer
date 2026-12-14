"use client";

import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { CoverageSection } from "@/components/student/coverage-section";
import { ReadOnlyScheduleCalendar } from "@/components/student/read-only-schedule-calendar";

export default function StudentSchedulePage() {
	const date = z.iso.date().safeParse(useSearchParams().get("date")).data;

	return (
		<>
			<CoverageSection />
			<ReadOnlyScheduleCalendar key={date} linkedDate={date} />
		</>
	);
}
