"use client";

import { ReadOnlyScheduleCalendar } from "@/components/student/read-only-schedule-calendar";
import { StudentHeader } from "@/components/student/student-header";

export default function StudentSchedulePage() {
	return (
		<div className="min-h-screen bg-background">
			<StudentHeader />
			<main className="container mx-auto px-4 py-8">
				<ReadOnlyScheduleCalendar />
			</main>
		</div>
	);
}
