const CALENDAR_APPS = [
	{ name: "google", userAgent: /Google-Calendar-Importer/i },
	{ name: "apple", userAgent: /dataaccessd|CalendarAgent/i },
	{ name: "outlook", userAgent: /Outlook|Microsoft\.Exchange|Microsoft Office/i },
] as const;

export type CalendarClient = (typeof CALENDAR_APPS)[number]["name"] | "other";

export function calendarClient(userAgent: string | null): CalendarClient {
	return CALENDAR_APPS.find((app) => app.userAgent.test(userAgent ?? ""))?.name ?? "other";
}
