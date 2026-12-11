"use client";

import { useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { AdminProfileCard } from "@/components/admin/settings/admin-profile-card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/convex/_generated/api";

export default function Settings() {
	const user = useQuery(api.users.getCurrentUser);
	const router = useRouter();

	if (!user) {
		return (
			<div className="flex min-h-[60vh] items-center justify-center">
				<Spinner />
			</div>
		);
	}

	return (
		<div className="mx-auto max-w-4xl space-y-8">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<h1 className="text-3xl font-bold tracking-tight">Settings</h1>
				<Button variant="ghost" onClick={() => router.push("/admin")}>
					<ArrowLeft className="mr-2 h-4 w-4" />
					Back to Dashboard
				</Button>
			</div>

			<AdminProfileCard user={user} />
		</div>
	);
}
