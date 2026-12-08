"use client";

import { AdminHeader } from "@/components/admin/admin-header";
import { StaffScheduleCalendar } from "@/components/admin/schedule/admin-schedule-view";
import { Spinner } from "@/components/ui/spinner";
import { useRequireAccess } from "@/hooks/use-require-access";
import { PAGE_ACCESS } from "@/lib/access";

export default function SchedulePage() {
	const { user, isAllowed: hasActiveAccess } = useRequireAccess(
		PAGE_ACCESS.adminOnly,
	);

	const isLoading = user === undefined;

	if (isLoading) {
		return (
			<div className="flex min-h-screen items-center justify-center">
				<Spinner />
			</div>
		);
	}

	if (!hasActiveAccess) {
		return null;
	}

	return (
		<div>
			<AdminHeader />
			<StaffScheduleCalendar />
		</div>
	);
}
