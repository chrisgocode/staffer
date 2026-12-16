"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { posthog } from "posthog-js";
import { useEffect } from "react";
import { api } from "@/convex/_generated/api";

export function AnalyticsIdentity() {
	const { isAuthenticated } = useConvexAuth();
	const user = useQuery(api.users.getCurrentUser, isAuthenticated ? {} : "skip");
	const userId = user?._id;
	const role = user?.role;

	useEffect(() => {
		if (userId) posthog.identify(userId, { role });
	}, [userId, role]);

	return null;
}
