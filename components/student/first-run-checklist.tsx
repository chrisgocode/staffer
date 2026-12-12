"use client";

import { LoadingRegion } from "@/components/ui/skeleton";
import { useMutation, useQuery } from "convex/react";
import { CheckCircle2, Circle, LoaderCircle, MinusCircle } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { getConvexErrorMessage } from "@/lib/convex-error";
import {
	type ChecklistStepKey,
	checklistSteps,
	isChecklistFinished,
} from "@/lib/first-run-checklist";
import { cn } from "@/lib/utils";

const STATE_ICONS = {
	todo: <Circle className="text-muted-foreground" aria-hidden />,
	reading: <LoaderCircle className="animate-spin text-primary" aria-hidden />,
	done: <CheckCircle2 className="text-ok" aria-hidden />,
	skipped: <MinusCircle className="text-muted-foreground" aria-hidden />,
};

export function FirstRunChecklist() {
	const student = useQuery(api.users.getFirstRunChecklist, {});
	const skipStep = useMutation(api.users.skipChecklistStep);

	if (student === undefined) return <ChecklistSkeleton />;

	if (!student) return null;

	const steps = checklistSteps(student);

	if (isChecklistFinished(steps)) return null;

	const skip = async (key: ChecklistStepKey) => {
		try {
			await skipStep({ step: key });
		} catch (error) {
			toast.error(getConvexErrorMessage(error, "Could not skip that step."));
		}
	};

	return <Checklist steps={steps} onSkip={skip} />;
}

export function ChecklistSkeleton() {
	return (
		<LoadingRegion>
			<Checklist steps={checklistSteps({})} />
		</LoadingRegion>
	);
}

function Checklist({
	steps,
	onSkip,
}: {
	steps: ReturnType<typeof checklistSteps>;
	onSkip?: (key: ChecklistStepKey) => Promise<void>;
}) {
	const headingId = useId();
	const doneCount = steps.filter((step) => step.state === "done").length;

	return (
		<section aria-labelledby={headingId} className="rounded-xl border bg-surface">
			<div className="flex items-baseline justify-between gap-3 p-4 pb-2">
				<h2 id={headingId} className="text-lg font-semibold">
					Get ready to be scheduled
				</h2>
				<p className="pending-text shrink-0 text-sm text-muted-foreground">
					{doneCount} of {steps.length} done
				</p>
			</div>
			<ol className="divide-y">
				{steps.map((step) => {
					const isOpen = step.state === "todo" || step.state === "reading";

					return (
						<li key={step.key} className="flex items-center gap-3 px-4 py-2">
							<span className="shrink-0 [&_svg]:size-5">{STATE_ICONS[step.state]}</span>
							<div className="min-w-0 flex-1">
								{isOpen ? (
									<Link
										prefetch={onSkip ? undefined : false}
										href={`/student/settings#${step.key}`}
										className="inline-flex min-h-11 items-center py-2 font-medium leading-snug text-primary underline-offset-4 hover:underline"
									>
										{step.title}
									</Link>
								) : (
									<p className="flex min-h-11 items-center font-medium text-muted-foreground line-through">
										{step.title}
									</p>
								)}
								<p className={cn("pb-2 text-sm", isOpen ? "text-muted-foreground" : "sr-only")}>
									{step.detail}
								</p>
							</div>
							{isOpen ? (
								<Button
									variant="ghost"
									className="shrink-0 text-muted-foreground"
									aria-label={`Skip: ${step.title}`}
									onClick={() => void onSkip?.(step.key)}
								>
									Skip
								</Button>
							) : (
								<span className="shrink-0 text-sm font-medium">
									{step.state === "done" ? "Done" : "Skipped"}
								</span>
							)}
						</li>
					);
				})}
			</ol>
		</section>
	);
}
