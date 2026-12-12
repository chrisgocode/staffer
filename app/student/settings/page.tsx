"use client";

import { useQuery } from "convex/react";
import { CalendarFeedSection } from "@/components/student/settings/calendar-feed-section";
import { ClassScheduleSection } from "@/components/student/settings/class-schedule-section";
import { SchedulePreferencesSection } from "@/components/student/settings/schedule-preferences-section";
import { StudentProfileSection } from "@/components/student/settings/student-profile-section";
import { InsetSection } from "@/components/ui/inset-section";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/convex/_generated/api";

export default function Settings() {
	const user = useQuery(api.users.getCurrentUser);
	const calendarFeed = useQuery(api.calendar.getMyCalendarUrl, {});

	if (!user || calendarFeed === undefined) {
		return (
			<div>
				<Spinner />
			</div>
		);
	}

	return (
		<div className="max-w-2xl space-y-8">
			<InsetSection title="Profile">
				<StudentProfileSection user={user} />
			</InsetSection>

			<InsetSection
				id="schedule"
				title="Class schedule"
				description="Upload your class schedule from Student Link so you are never scheduled during class."
			>
				<ClassScheduleSection schedule={user.schedule} />
			</InsetSection>

			<InsetSection
				id="preferences"
				title="Schedule preferences"
				description="Mark days or times when you prefer not to work."
			>
				<SchedulePreferencesSection savedPreferencesBySemester={user.preferences?.schedule} />
			</InsetSection>

			<InsetSection
				id="calendar"
				title="Calendar feed"
				description="Your shifts and scheduled events, kept up to date in your calendar app."
			>
				<CalendarFeedSection calendarUrl={calendarFeed?.url ?? ""} />
			</InsetSection>
		</div>
	);
}
