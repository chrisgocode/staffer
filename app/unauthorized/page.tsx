"use client";

import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { LogOut } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { posthog } from "posthog-js";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { unauthorizedView } from "@/lib/unauthorized-page";

export default function Unauthorized() {
	const { signOut } = useAuthActions();
	const user = useQuery(api.users.getCurrentUser);
	const [isSigningOut, setIsSigningOut] = useState(false);
	const view = unauthorizedView(user);

	const handleSignOut = async () => {
		setIsSigningOut(true);
		await signOut();
		posthog.reset();
		window.location.replace("/");
	};

	return (
		<div className="min-h-dvh bg-background">
			<header className="border-b border-border bg-card">
				<div className="container mx-auto flex h-20 items-center gap-2 px-4">
					<Image src="/favicon.svg" alt="" width={44} height={44} aria-hidden="true" />
					<span className="text-xl font-semibold">NC Staffer</span>
				</div>
			</header>

			<main className="container mx-auto px-4 py-16 sm:py-24">
				{view.kind === "loading" ? (
					<LoadingRegion className="max-w-2xl">
						<Skeleton className="h-[2.125rem] w-4/5 max-w-md sm:h-10" />
						<Skeleton className="mt-4 h-7 w-2/3 max-w-xl" />
						<div className="mt-8 border-y border-border py-5 text-sm">
							<p className="flex flex-wrap items-center gap-x-1">
								Signed in as <Skeleton className="h-5 w-72 max-w-full" />
							</p>
						</div>
						<Skeleton className="mt-8 h-11 w-44" />
					</LoadingRegion>
				) : (
					<div className="max-w-2xl">
						<h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{view.heading}</h1>
						<p className="mt-4 max-w-xl text-base leading-7 text-muted-foreground">
							{view.explanation}
						</p>
						{view.howToAsk && <p className="mt-2 max-w-xl text-base leading-7">{view.howToAsk}</p>}

						{view.signedInAs && (
							<div className="mt-8 border-y border-border py-5 text-sm">
								<p>
									Signed in as <span className="font-medium">{view.signedInAs}</span>
								</p>
							</div>
						)}

						{view.action.kind === "signOut" ? (
							<Button
								type="button"
								className="mt-8 h-11"
								onClick={() => void handleSignOut()}
								disabled={isSigningOut}
							>
								<LogOut />
								{isSigningOut ? "Signing out…" : view.action.label}
							</Button>
						) : (
							<Button asChild className="mt-8 h-11">
								<Link href="/">{view.action.label}</Link>
							</Button>
						)}
					</div>
				)}
			</main>
		</div>
	);
}
