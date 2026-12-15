"use client";

import { WhatsNew } from "@/components/whats-new";
import { LoadingRegion } from "@/components/ui/skeleton";
import type { FunctionReturnType } from "convex/server";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { AdminProfileCard } from "@/components/admin/settings/admin-profile-card";
import { NotificationSettings } from "@/components/notification-settings";
import { Button } from "@/components/ui/button";
import type { api } from "@/convex/_generated/api";

export function AdminSettingsSkeleton() {
	return (
		<LoadingRegion>
			<AdminSettings />
		</LoadingRegion>
	);
}

export function AdminSettings({
	user,
}: {
	user?: NonNullable<FunctionReturnType<typeof api.users.getCurrentUser>>;
}) {
	const router = useRouter();

	return (
		<div className="mx-auto max-w-4xl space-y-8">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<h1 className="text-3xl font-bold tracking-tight">Settings</h1>
				<Button variant="ghost" onClick={() => router.push("/admin")}>
					<ArrowLeft className="mr-2 h-4 w-4" />
					Back to Today
				</Button>
			</div>

			<AdminProfileCard user={user ?? { name: "", email: "" }} />

			{user && <NotificationSettings />}
			{user && <WhatsNew user={user} replay />}
		</div>
	);
}
