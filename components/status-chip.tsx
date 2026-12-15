import { cn } from "@/lib/utils";
import {
	type SignupStatus,
	type StatusRole,
	type StatusGlyph,
	signupStatusView,
} from "@/lib/signup-status";
import { testIds } from "@/lib/test-ids";

const ROLE_CLASSES = {
	ok: "bg-ok-soft text-ok",
	warn: "bg-warn-soft text-warn",
} as const satisfies Record<StatusRole, string>;

function GlyphIcon({ glyph }: { glyph: StatusGlyph }) {
	if (glyph === "dashedClock") {
		return (
			<svg
				viewBox="0 0 24 24"
				className="size-4 shrink-0"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				aria-hidden="true"
			>
				<circle cx="12" cy="12" r="9" strokeDasharray="3.5 3" />
				<path d="M12 7.5V12l3 2" />
			</svg>
		);
	}

	return (
		<svg
			viewBox="0 0 24 24"
			className="size-4 shrink-0"
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="10" fill="currentColor" />
			<path
				d="m7.5 12.5 3 3 6-6.5"
				fill="none"
				stroke="var(--surface)"
				strokeWidth="2.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

export function StatusChip({
	status,
	className,
}: {
	status: SignupStatus;
	className?: string;
}) {
	const { word, glyph, role } = signupStatusView(status);

	return (
		<span
			data-testid={testIds.signupStatus}
			className={cn(
				"inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium",
				ROLE_CLASSES[role],
				className,
			)}
		>
			<GlyphIcon glyph={glyph} />
			{word}
		</span>
	);
}
