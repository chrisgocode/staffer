import { HomeGreeting } from "@/components/student/home-greeting";
import { NextUp } from "@/components/student/next-up";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { HomeSignups } from "@/components/student/home-signups";

export default function StudentHomePage() {
	return (
		<div className="space-y-4">
			<HomeGreeting />
			<NextUp />
			<Button asChild>
				<Link href="/student/events">Browse events</Link>
			</Button>
			<HomeSignups />
		</div>
	);
}
