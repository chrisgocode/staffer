"use client";

import { LoadingRegion } from "@/components/ui/skeleton";
import type { FunctionReturnType } from "convex/server";
import { CalendarFeedSection } from "@/components/student/settings/calendar-feed-section";
import { ClassScheduleSection } from "@/components/student/settings/class-schedule-section";
import { SchedulePreferencesSection } from "@/components/student/settings/schedule-preferences-section";
import { NotificationsSection } from "@/components/student/settings/notifications-section";
import { StudentProfileSection } from "@/components/student/settings/student-profile-section";
import { InsetSection } from "@/components/ui/inset-section";
import type { api } from "@/convex/_generated/api";

export function StudentSettingsSkeleton() {
	return (
		<LoadingRegion>
			<StudentSettings />
		</LoadingRegion>
	);
}

export function StudentSettings({
	user,
	calendarUrl,
}: {
	user?: NonNullable<FunctionReturnType<typeof api.users.getCurrentUser>>;
	calendarUrl?: string;
}) {
	return (
		<div className="max-w-2xl space-y-8">
			<InsetSection title="Profile">
				<StudentProfileSection user={user ?? { name: "", email: "" }} />
			</InsetSection>

			<InsetSection
				id="schedule"
				title="Class schedule"
				description="Upload your class schedule from Student Link so you are never scheduled during class."
			>
				<ClassScheduleSection schedule={user?.schedule} />
			</InsetSection>

			<InsetSection
				id="preferences"
				title="Schedule preferences"
				description="Mark days or times when you prefer not to work."
			>
				<SchedulePreferencesSection savedPreferencesBySemester={user?.preferences?.schedule} />
			</InsetSection>

			{user && (
				<InsetSection id="notifications" title="Notifications">
					<NotificationsSection />
				</InsetSection>
			)}

			<InsetSection
				id="calendar"
				title="Calendar feed"
				description="Your shifts and scheduled events, kept up to date in your calendar app."
			>
				<CalendarFeedSection calendarUrl={calendarUrl} />
			</InsetSection>
		</div>
	);
}
