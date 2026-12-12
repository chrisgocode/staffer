import { type ReactNode, useId } from "react";

export function InsetSection({
	title,
	description,
	children,
}: {
	title: string;
	description?: string;
	children: ReactNode;
}) {
	const headingId = useId();

	return (
		<section aria-labelledby={headingId} className="space-y-2">
			<div className="px-1">
				<h2
					id={headingId}
					className="text-xs font-semibold uppercase tracking-widest text-muted-foreground"
				>
					{title}
				</h2>
				{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
			</div>
			<div className="divide-y divide-border overflow-hidden rounded-xl border bg-surface">
				{children}
			</div>
		</section>
	);
}
