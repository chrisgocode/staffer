"use client";

import { useQuery } from "convex/react";
import { AdminToday } from "@/components/admin/today/admin-today";
import { CoverageQueue } from "@/components/admin/today/coverage-queue";
import { api } from "@/convex/_generated/api";

export default function AdminTodayPage() {
	const access = useQuery(api.users.getAccess);

	return (
		<>
			<AdminToday />
			{access?.role === "ADMIN" && <CoverageQueue />}
		</>
	);
}
