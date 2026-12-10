"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { api } from "@/convex/_generated/api";

const demoAccounts = [
	{ account: "admin", label: "Sign in as demo admin" },
	{ account: "student", label: "Sign in as demo student" },
	{ account: "eventManager", label: "Sign in as demo event manager" },
];

/** One-click demo accounts. Shown only on previews that have them enabled. */
export function DemoSignIn() {
	const { signIn } = useAuthActions();
	const enabled = useQuery(api.demoAccounts.isEnabled);

	if (!enabled) return null;

	const handleSignIn = async (account: string) => {
		try {
			await signIn("demo", { account });
		} catch (error) {
			console.error(error);
			toast.error("Could not sign in as the demo account");
		}
	};

	return (
		<Card className="mt-4 w-full max-w-md">
			<CardHeader className="space-y-1">
				<CardTitle className="text-lg font-semibold">Demo accounts</CardTitle>
				<CardDescription>
					This preview has demo accounts. No Google account needed.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				{demoAccounts.map(({ account, label }) => (
					<Button
						key={account}
						variant="outline"
						onClick={() => void handleSignIn(account)}
					>
						{label}
					</Button>
				))}
			</CardContent>
		</Card>
	);
}
