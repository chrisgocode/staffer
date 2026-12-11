export type SignupStatus = "PENDING" | "SCHEDULED";

export type StatusGlyph = "dashedClock" | "filledCheck";

export type StatusRole = "ok" | "warn";

export type SignupStatusView = {
	word: string;
	glyph: StatusGlyph;
	role: StatusRole;
};

const VIEWS = {
	PENDING: { word: "Pending approval", glyph: "dashedClock", role: "warn" },
	SCHEDULED: { word: "Scheduled", glyph: "filledCheck", role: "ok" },
} as const satisfies Record<SignupStatus, SignupStatusView>;

export function signupStatusView(status: SignupStatus): SignupStatusView {
	return VIEWS[status];
}
