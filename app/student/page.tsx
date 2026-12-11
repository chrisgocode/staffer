import Link from "next/link";
import { Button } from "@/components/ui/button";
import { HomeSignups } from "@/components/student/home-signups";

export default function StudentHomePage() {
	return (
		<div className="space-y-4">
			<p className="text-muted-foreground">
				Your next shift and signups will show up here.
			</p>
			<Button asChild>
				<Link href="/student/events">Browse events</Link>
			</Button>
			<HomeSignups />
		</div>
	);
}
