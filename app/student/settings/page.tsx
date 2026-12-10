"use client";

import { useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { CalendarFeedSection } from "@/components/student/settings/calendar-feed-section";
import { ClassScheduleSection } from "@/components/student/settings/class-schedule-section";
import { SchedulePreferencesSection } from "@/components/student/settings/schedule-preferences-section";
import { StudentProfileSection } from "@/components/student/settings/student-profile-section";
import { StudentHeader } from "@/components/student/student-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/convex/_generated/api";

export default function Settings() {
	const user = useQuery(api.users.getCurrentUser);
	const calendarURL = useQuery(api.calendar.getMyCalendarUrl, {});
	const router = useRouter();

	if (!user || !calendarURL) {
		return (
			<div>
				<Spinner />
			</div>
		);
	}

	return (
		<div className="min-h-screen bg-background">
			<StudentHeader />
			<main className="container mx-auto px-4 py-8">
				<div>
					<div className="flex flex-row justify-between max-w-3xl mx-auto mb-6">
						<h2 className="text-3xl font-bold tracking-tight">Settings</h2>
						<Button variant="ghost" onClick={() => router.push("/student")}>
							<ArrowLeft className="h-4 w-4 mr-2" />
							Back to Dashboard
						</Button>
					</div>
					<Card className="max-w-3xl mx-auto p-8">
						<StudentProfileSection user={user} />
						<CalendarFeedSection
							calendarUrl={user.calendarToken ? calendarURL.url : ""}
						/>
						<ClassScheduleSection schedule={user.schedule} />
						<SchedulePreferencesSection
							savedPreferencesBySemester={user.preferences?.schedule}
						/>
					</Card>
				</div>
			</main>
		</div>
	);
}
