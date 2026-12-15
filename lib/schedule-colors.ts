export const staffColors = [
	"bg-staff-1/20 border-staff-1/50 text-foreground",
	"bg-staff-2/20 border-staff-2/50 text-foreground",
	"bg-staff-3/20 border-staff-3/50 text-foreground",
	"bg-staff-4/20 border-staff-4/50 text-foreground",
	"bg-staff-5/20 border-staff-5/50 text-foreground",
	"bg-staff-6/20 border-staff-6/50 text-foreground",
	"bg-staff-7/20 border-staff-7/50 text-foreground",
	"bg-staff-8/20 border-staff-8/50 text-foreground",
	"bg-staff-9/20 border-staff-9/50 text-foreground",
	"bg-staff-10/20 border-staff-10/50 text-foreground",
	"bg-staff-11/20 border-staff-11/50 text-foreground",
	"bg-staff-12/20 border-staff-12/50 text-foreground",
	"bg-staff-13/20 border-staff-13/50 text-foreground",
	"bg-staff-14/20 border-staff-14/50 text-foreground",
	"bg-staff-15/20 border-staff-15/50 text-foreground",
];

export function getStaffColor(index: number): string {
	return staffColors[
		((index % staffColors.length) + staffColors.length) % staffColors.length
	];
}
