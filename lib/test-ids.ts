export const testIds = {
	signupStatus: "signup-status",
	upcomingEvent: "upcoming-event",
	staffMember: "staff-member",
	scheduleShift: "schedule-shift",
	shiftResizeStart: "shift-resize-start",
	shiftResizeEnd: "shift-resize-end",
} as const;

export type TestId = (typeof testIds)[keyof typeof testIds];
