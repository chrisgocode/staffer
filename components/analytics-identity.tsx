"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { posthog } from "posthog-js";
import { useEffect } from "react";
import { api } from "@/convex/_generated/api";
import { runningAsInstalledApp } from "@/lib/installed-app";

export function AnalyticsIdentity() {
	const { isAuthenticated } = useConvexAuth();
	const user = useQuery(api.users.getCurrentUser, isAuthenticated ? {} : "skip");
	const userId = user?._id;
	const role = user?.role;

	useEffect(() => {
		if (!userId) return;

		const installed = runningAsInstalledApp();

		posthog.identify(userId, installed ? { role, app_installed: true } : { role });
	}, [userId, role]);

	return null;
}
