"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { LogOut, Plus, Settings } from "lucide-react";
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

interface AdminHeaderProps {
	onCreateEvent?: () => void;
}

export function AdminHeader({ onCreateEvent }: AdminHeaderProps) {
	const { signOut } = useAuthActions();
	const router = useRouter();
	const user = useQuery(api.users.getCurrentUser);

	if (!user) return null;

	const isAdmin = user.role === "ADMIN";

	const handleSettingsClick = () => {
		router.push("/admin/settings");
	};

	const handleSignOut = async () => {
		await signOut();
		window.location.replace("/");
	};

	return (
		<header className="border-b border-border bg-card">
			<div className="container mx-auto px-3 py-3 sm:px-4 sm:py-4">
				<div className="grid grid-cols-[auto_1fr_auto] items-center gap-1 sm:gap-2">
					<div className="flex items-center gap-1">
						<Link
							href="/admin"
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
						<span className="hidden rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary lg:inline-flex">
							{isAdmin ? "Admin" : "Event Manager"}
						</span>
					</div>
					<div className="flex justify-center">
						<NavigationMenu viewport={false}>
							<NavigationMenuList>
								{isAdmin && (
									<NavigationMenuItem>
										<NavigationMenuLink asChild>
											<Link href="/admin">Events</Link>
										</NavigationMenuLink>
									</NavigationMenuItem>
								)}
								{isAdmin && (
									<NavigationMenuItem>
										<NavigationMenuLink asChild>
											<Link href="/admin/schedule">Schedule</Link>
										</NavigationMenuLink>
									</NavigationMenuItem>
								)}
								{!isAdmin && (
									<NavigationMenuItem>
										<NavigationMenuLink asChild>
											<Link href="/student">Sign Up For Events</Link>
										</NavigationMenuLink>
									</NavigationMenuItem>
								)}
							</NavigationMenuList>
						</NavigationMenu>
					</div>
					<div className="flex items-center justify-end gap-2">
						{onCreateEvent && (
							<Button
								onClick={onCreateEvent}
								className="size-11 p-0 lg:w-auto lg:px-4"
								aria-label="Create new event"
							>
								<Plus className="h-4 w-4" />
								<span className="hidden lg:inline">Create New Event</span>
							</Button>
						)}
						<div className="flex flex-row gap-2">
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
									{isAdmin && (
										<DropdownMenuItem onClick={handleSettingsClick}>
											<Settings className="mr-2 h-4 w-4" />
											Settings
										</DropdownMenuItem>
									)}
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
			</div>
		</header>
	);
}
