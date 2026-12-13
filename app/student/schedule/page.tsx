"use client";

import { CoverageSection } from "@/components/student/coverage-section";
import { ReadOnlyScheduleCalendar } from "@/components/student/read-only-schedule-calendar";

export default function StudentSchedulePage() {
	return (
		<>
			<CoverageSection />
			<ReadOnlyScheduleCalendar />
		</>
	);
}
