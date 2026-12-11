"use client";

import { DemoSignIn } from "@/components/auth/demo-sign-in";
import { GoogleSignIn } from "@/components/auth/google-sign-in";

export default function HomePage() {
	return (
		<main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-background to-secondary/20 p-4">
			<div className="mb-8 text-center">
				<h1 className="text-4xl font-bold tracking-tight text-foreground mb-2">
					Newbury Center Portal
				</h1>
				<p className="text-base text-muted-foreground">
					Event signups, scheduling, and more soon to come!
				</p>
			</div>
			<GoogleSignIn />
			<DemoSignIn />
		</main>
	);
}
