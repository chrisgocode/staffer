import { Input } from "@/components/ui/input";

export function StaffSearch({ value, onChange }: {
	value: string;
	onChange?: (value: string) => void;
}) {
	return (
		<Input
			type="search"
			aria-label="Search staff"
			placeholder="Search staff"
			value={value}
			readOnly={!onChange}
			onChange={(event) => onChange?.(event.target.value)}
			className="min-h-11"
		/>
	);
}
