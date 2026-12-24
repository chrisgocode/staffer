export const testIds = {
	signupStatus: "signup-status",
	upcomingEvent: "upcoming-event",
} as const;

export type TestId = (typeof testIds)[keyof typeof testIds];
