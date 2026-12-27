"use client";

import { RefreshCwIcon } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { createVersionWatch, fetchDeployedVersion, VERSION_POLL_MS } from "@/lib/new-version";

const RETURN_EVENTS = ["focus", "online", "pageshow"] as const;

export function NewVersionNotice({ currentVersion }: { currentVersion: string }) {
	useEffect(() => {
		let shown: ReturnType<typeof toast> | undefined;

		const watch = createVersionWatch({
			currentVersion,
			isVisible: () => document.visibilityState === "visible",
			fetchVersion: fetchDeployedVersion,
			startTimer: (run, ms) => {
				const timer = window.setTimeout(run, ms);

				return () => window.clearTimeout(timer);
			},
			onNewVersion: () => {
				if (shown !== undefined) toast.dismiss(shown);

				shown = toast("NC Staffer has been updated", {
					description: "Refresh to get the latest version.",
					icon: <RefreshCwIcon aria-hidden className="size-4" />,
					duration: Number.POSITIVE_INFINITY,
					action: { label: "Refresh", onClick: () => window.location.reload() },
					cancel: { label: "Later", onClick: () => {} },
				});
			},
		});

		const interval = window.setInterval(watch.check, VERSION_POLL_MS);

		document.addEventListener("visibilitychange", watch.check);

		for (const type of RETURN_EVENTS) window.addEventListener(type, watch.check);

		return () => {
			watch.stop();
			window.clearInterval(interval);
			document.removeEventListener("visibilitychange", watch.check);

			for (const type of RETURN_EVENTS) window.removeEventListener(type, watch.check);
		};
	}, [currentVersion]);

	return null;
}
