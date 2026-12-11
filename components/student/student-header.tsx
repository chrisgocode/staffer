"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { LogOut, Settings } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import {
	NavigationMenu,
	NavigationMenuItem,
	NavigationMenuLink,
	NavigationMenuList,
} from "@/components/ui/navigation-menu";
import { api } from "@/convex/_generated/api";
import { getInitialsFromName } from "@/lib/name-util";
import { ModeToggle } from "../ui/mode-toggle";

export function StudentHeader() {
	const { signOut } = useAuthActions();
	const router = useRouter();
	const user = useQuery(api.users.getCurrentUser);

	if (!user) return null;

	const handleSettingsClick = () => {
		router.push("/student/settings");
	};

	const handleSignOut = async () => {
		await signOut();
		window.location.replace("/");
	};

	const isEventManager = user.role === "ADMIN" || user.canManageEvents;

	return (
		<header className="border-b border-border bg-card">
			<div className="container mx-auto px-3 py-3 sm:px-4 sm:py-4">
				<div className="grid grid-cols-[auto_1fr_auto] items-center gap-1 sm:gap-2">
					<div className="flex items-center gap-1">
						<Link
							href="/student"
							className="flex size-11 shrink-0 items-center justify-center sm:size-12"
						>
							<Image
								src="/favicon.svg"
								alt="NC Event Staffing"
								width={48}
								height={48}
								className="size-9 sm:size-12"
							/>
						</Link>
						<h1 className="hidden text-xl font-semibold xl:block">
							NC Event Staffing
						</h1>
					</div>
					<div className="flex justify-center">
						<NavigationMenu viewport={false}>
							<NavigationMenuList>
								<NavigationMenuItem>
									<NavigationMenuLink asChild>
										<Link href="/student/schedule">Schedule</Link>
									</NavigationMenuLink>
								</NavigationMenuItem>
								{isEventManager && (
									<NavigationMenuItem className="hidden md:block">
										<NavigationMenuLink asChild>
											<Link href="/admin">Create Events</Link>
										</NavigationMenuLink>
									</NavigationMenuItem>
								)}
							</NavigationMenuList>
						</NavigationMenu>
					</div>
					<div className="flex items-center justify-end gap-2">
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									className="relative size-11 rounded-full"
								>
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
										<p className="text-xs text-muted-foreground">
											{user.email}
										</p>
									</div>
								</DropdownMenuLabel>
								<DropdownMenuSeparator />
								<DropdownMenuItem onClick={handleSettingsClick}>
									<Settings className="mr-2 h-4 w-4" />
									Settings
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => void handleSignOut()}>
									<LogOut className="mr-2 h-4 w-4" />
									Sign Out
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
						<ModeToggle />
					</div>
				</div>
			</div>
		</header>
	);
}
