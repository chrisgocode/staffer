"use client";

import { useQuery } from "convex/react";
import { CalendarFeedSection } from "@/components/student/settings/calendar-feed-section";
import { ClassScheduleSection } from "@/components/student/settings/class-schedule-section";
import { SchedulePreferencesSection } from "@/components/student/settings/schedule-preferences-section";
import { StudentProfileSection } from "@/components/student/settings/student-profile-section";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/convex/_generated/api";

export default function Settings() {
	const user = useQuery(api.users.getCurrentUser);
	const calendarURL = useQuery(api.calendar.getMyCalendarUrl, {});

	if (!user || !calendarURL) {
		return (
			<div>
				<Spinner />
			</div>
		);
	}

	return (
		<Card className="max-w-3xl p-8">
			<StudentProfileSection user={user} />
			<CalendarFeedSection
				calendarUrl={user.calendarToken ? calendarURL.url : ""}
			/>
			<ClassScheduleSection schedule={user.schedule} />
			<SchedulePreferencesSection
				savedPreferencesBySemester={user.preferences?.schedule}
			/>
		</Card>
	);
}
