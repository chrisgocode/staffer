"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { posthog } from "posthog-js";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/convex/_generated/api";
import { getInitialsFromName } from "@/lib/name-util";

export function AccountMenu() {
	const { signOut } = useAuthActions();
	const user = useQuery(api.users.getCurrentUser);

	if (!user) return null;

	const handleSignOut = async () => {
		await signOut();
		posthog.reset();
		window.location.replace("/");
	};

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="ghost" className="relative size-11 rounded-full">
					<Avatar>
						{user.imageUrl ? (
							<AvatarImage src={user.imageUrl} />
						) : (
							<AvatarFallback aria-hidden="true">
								{getInitialsFromName(user.name)}
							</AvatarFallback>
						)}
					</Avatar>
					<span className="sr-only">Account menu</span>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuLabel>
					<div className="flex flex-col space-y-1">
						<p className="text-sm font-medium">{user.name}</p>
						<p className="text-xs text-muted-foreground">{user.email}</p>
					</div>
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				{user.role === "ADMIN" && (
					<DropdownMenuItem asChild>
						<Link href="/admin/settings">
							<Settings className="mr-2 h-4 w-4" />
							Settings
						</Link>
					</DropdownMenuItem>
				)}
				<DropdownMenuItem onClick={() => void handleSignOut()}>
					<LogOut className="mr-2 h-4 w-4" />
					Sign Out
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
