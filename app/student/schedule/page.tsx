"use client";

import { ReadOnlyScheduleCalendar } from "@/components/student/read-only-schedule-calendar";
import { StudentHeader } from "@/components/student/student-header";
import { Spinner } from "@/components/ui/spinner";
import { useRequireAccess } from "@/hooks/use-require-access";
import { PAGE_ACCESS } from "@/lib/access";

export default function StudentSchedulePage() {
	const { user, isAllowed: canViewSchedule } = useRequireAccess(
		PAGE_ACCESS.student,
	);

	if (user === undefined) {
		return (
			<div className="flex min-h-screen items-center justify-center">
				<Spinner />
			</div>
		);
	}

	if (!canViewSchedule) return null;

	return (
		<div className="min-h-screen bg-background">
			<StudentHeader />
			<main className="container mx-auto px-4 py-8">
				<ReadOnlyScheduleCalendar />
			</main>
		</div>
	);
}
