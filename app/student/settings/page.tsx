"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
	StudentSettings,
	StudentSettingsSkeleton,
} from "@/components/student/settings/settings-view";

export default function Settings() {
	const user = useQuery(api.users.getCurrentUser);
	const calendarFeed = useQuery(api.calendar.getMyCalendarUrl, {});

	if (!user || calendarFeed === undefined) return <StudentSettingsSkeleton />;

	return <StudentSettings user={user} calendarUrl={calendarFeed?.url ?? ""} />;
}
