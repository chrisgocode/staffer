"use client";

import { DemoSignIn } from "@/components/auth/demo-sign-in";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import { Spinner } from "@/components/ui/spinner";
import { useRequireAccess } from "@/hooks/use-require-access";
import { PAGE_ACCESS } from "@/lib/access";

export default function HomePage() {
	const { user } = useRequireAccess(PAGE_ACCESS.landing);

	if (user === undefined) {
		return (
			<main className="flex min-h-screen items-center justify-center">
				<Spinner />
			</main>
		);
	}

	if (user) {
		return null;
	}

	return (
		<main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-background to-secondary/20 p-4">
			<div className="mb-8 text-center">
				<h1 className="text-4xl font-bold tracking-tight text-foreground mb-2">
					Newbury Center Portal
				</h1>
				<p className="text-lg text-muted-foreground">
					Event signups, scheduling, and more soon to come!
				</p>
			</div>
			<GoogleSignIn />
			<DemoSignIn />
		</main>
	);
}
