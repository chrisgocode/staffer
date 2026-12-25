import { posthog } from "posthog-js";
import { runningAsInstalledApp } from "@/lib/installed-app";
import { RELAY_PATH } from "@/lib/posthog-relay";

const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;

if (token) {
	posthog.init(token, {
		api_host: RELAY_PATH,
		ui_host: "https://us.posthog.com",
		defaults: "2026-08-30",
		capture_exceptions: true,
		disable_session_recording: true,
		disable_surveys: true,
	});
	posthog.register({ app_display: runningAsInstalledApp() ? "installed" : "browser" });
	window.addEventListener("appinstalled", () => posthog.capture("app_installed"));
} else if (process.env.NODE_ENV === "development") {
	console.warn(
		"NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured",
	);
}
