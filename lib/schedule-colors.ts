export const staffColors = [
	"bg-staff-1/15 border-staff-1/80 text-foreground",
	"bg-staff-2/15 border-staff-2/80 text-foreground",
	"bg-staff-3/15 border-staff-3/80 text-foreground",
	"bg-staff-4/15 border-staff-4/80 text-foreground",
	"bg-staff-5/15 border-staff-5/80 text-foreground",
	"bg-staff-6/15 border-staff-6/80 text-foreground",
	"bg-staff-7/15 border-staff-7/80 text-foreground",
	"bg-staff-8/15 border-staff-8/80 text-foreground",
	"bg-staff-9/15 border-staff-9/80 text-foreground",
	"bg-staff-10/15 border-staff-10/80 text-foreground",
	"bg-staff-11/15 border-staff-11/80 text-foreground",
	"bg-staff-12/15 border-staff-12/80 text-foreground",
	"bg-staff-13/15 border-staff-13/80 text-foreground",
	"bg-staff-14/15 border-staff-14/80 text-foreground",
	"bg-staff-15/15 border-staff-15/80 text-foreground",
];

export function getStaffColor(index: number): string {
	return staffColors[
		((index % staffColors.length) + staffColors.length) % staffColors.length
	];
}
