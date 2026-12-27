"use client";

import { useQuery } from "convex/react";
import { AdminToday } from "@/components/admin/today/admin-today";
import { CoverageQueue } from "@/components/admin/today/coverage-queue";
import { SectionBoundary } from "@/components/error-boundaries";
import { api } from "@/convex/_generated/api";

export default function AdminTodayPage() {
	const access = useQuery(api.users.getAccess);

	return (
		<>
			<SectionBoundary content="pending signups">
				<AdminToday />
			</SectionBoundary>
			{access?.role === "ADMIN" && (
				<SectionBoundary content="coverage requests">
					<CoverageQueue />
				</SectionBoundary>
			)}
		</>
	);
}
