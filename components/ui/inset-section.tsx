import { type ReactNode, useCallback, useId } from "react";

export function InsetSection({
	id,
	title,
	description,
	children,
}: {
	id?: string;
	title: string;
	description?: string;
	children: ReactNode;
}) {
	const headingId = useId();

	const scrollWhenLinked = useCallback(
		(section: HTMLElement | null) => {
			if (section && id && location.hash === `#${id}`) section.scrollIntoView({ block: "start" });
		},
		[id],
	);

	return (
		<section ref={scrollWhenLinked} id={id} aria-labelledby={headingId} className="scroll-mt-20 space-y-2">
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
