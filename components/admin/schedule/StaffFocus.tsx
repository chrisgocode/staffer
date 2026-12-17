import { createContext, useState } from "react";
import type { StaffMember } from "@/lib/types";

export function useStaffFocus(staff: StaffMember[]) {
	const [selected, select] = useState<string | null>(null);
	const [hovered, hover] = useState<string | null>(null);
	const member = staff.find((s) => s._id === selected) ?? null;

	return {
		member,
        availableFor: (active: StaffMember | null) => active ?? member,
		hover,
		highlight: hovered ?? selected,
		select: (id: string) => select(id === selected ? null : id),
	};
}

export const StaffFocus = createContext<ReturnType<typeof useStaffFocus> | null>(null);
