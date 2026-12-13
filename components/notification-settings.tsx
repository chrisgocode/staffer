"use client";

import { useId } from "react";
import { InsetSection } from "@/components/ui/inset-section";
import { Switch } from "@/components/ui/switch";
import { usePushDevice } from "@/hooks/use-push-device";

const UNAVAILABLE_HINTS = {
	blocked: { status: "Blocked", hint: "Allow notifications for NC Staffing in your browser or phone settings." },
	install: { status: "Needs Home Screen", hint: "Add NC Staffing to your Home Screen, then open it from there to turn this on." },
};

export function NotificationSettings() {
	const push = usePushDevice();
	const labelId = useId();
	const hintId = useId();

	if (push.state === "unavailable") return null;

	const blocker = push.state === "blocked" || push.state === "install" ? UNAVAILABLE_HINTS[push.state] : null;

	return (
		<InsetSection
			id="notifications"
			title="Notifications"
			description="Signup, schedule and coverage updates. They always land in your inbox."
		>
			<div className="grid gap-2 p-4">
				<div className="flex items-center justify-between gap-4">
					<div className="grid gap-0.5">
						<p id={labelId} className="flex flex-wrap items-center gap-2 text-sm font-medium">
							This device
							{blocker && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{blocker.status}</span>}
						</p>
						<p id={hintId} className="text-sm text-muted-foreground">{blocker?.hint ?? "Arrives even when the app is closed."}</p>
					</div>
					{!blocker && (
						<Switch
							aria-labelledby={labelId}
							aria-describedby={hintId}
							checked={push.state === "on"}
							onCheckedChange={(on) => void (on ? push.turnOn() : push.turnOff())}
						/>
					)}
				</div>
				{push.problem && <p role="alert" className="text-sm text-danger">{push.problem}</p>}
			</div>
		</InsetSection>
	);
}
