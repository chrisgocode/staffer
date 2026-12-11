export type SignupStatus = "PENDING" | "SCHEDULED";

export type StatusShape = "dashedClock" | "filledCheck";

export type StatusRole = "ok" | "warn";

export type SignupStatusView = {
	word: string;
	shape: StatusShape;
	role: StatusRole;
};

const VIEWS = {
	PENDING: { word: "Pending approval", shape: "dashedClock", role: "warn" },
	SCHEDULED: { word: "Scheduled", shape: "filledCheck", role: "ok" },
} as const satisfies Record<SignupStatus, SignupStatusView>;

export function signupStatusView(status: SignupStatus): SignupStatusView {
	return VIEWS[status];
}
