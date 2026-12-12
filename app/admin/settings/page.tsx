"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AdminSettings, AdminSettingsSkeleton } from "@/components/admin/settings/settings-view";

export default function Settings() {
	const user = useQuery(api.users.getCurrentUser);

	return user ? <AdminSettings user={user} /> : <AdminSettingsSkeleton />;
}
