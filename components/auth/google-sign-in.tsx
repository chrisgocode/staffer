"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

export function GoogleSignIn() {
	const { signIn } = useAuthActions();
	const [problem, setProblem] = useState<string | null>(null);

	const handleSignIn = async () => {
		try {
			await signIn("google");
		} catch (error) {
			console.error(error);
			setProblem("Couldn't start Google sign-in. Try again.");
		}
	};

	return (
		<Card className="w-full max-w-md">
			<CardHeader className="space-y-1">
				<CardTitle className="text-xl font-semibold">Sign In</CardTitle>
				<CardDescription>
					Use your @bu.edu email to access the platform
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<Button onClick={() => void handleSignIn()} className="w-full">
					Sign in with Google
				</Button>
				{problem && (
					<p role="alert" className="text-sm text-danger">
						{problem}
					</p>
				)}
			</CardContent>
		</Card>
	);
}
