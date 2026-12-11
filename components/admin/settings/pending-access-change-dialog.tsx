"use client";

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export type PendingAccessChange =
	| { type: "role"; email: string; role: "ADMIN" | "STUDENT" }
	| { type: "revoke"; email: string };

function confirmationText(change: PendingAccessChange | null) {
	if (change?.type === "revoke") {
		return {
			title: "Revoke access?",
			description: `${change.email} will immediately lose access to the application.`,
			action: "Revoke access",
		};
	}

	return {
		title: "Change this role?",
		description: `${change?.email} will become ${change?.role === "ADMIN" ? "an administrator" : "a student"}.`,
		action: "Change role",
	};
}

export function PendingAccessChangeDialog({
	pendingChange,
	onDismiss,
	onConfirm,
}: {
	pendingChange: PendingAccessChange | null;
	onDismiss: () => void;
	onConfirm: () => void;
}) {
	const text = confirmationText(pendingChange);

	return (
		<AlertDialog
			open={pendingChange !== null}
			onOpenChange={(open) => !open && onDismiss()}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{text.title}</AlertDialogTitle>
					<AlertDialogDescription>{text.description}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Cancel</AlertDialogCancel>
					<AlertDialogAction
						className={
							pendingChange?.type === "revoke"
								? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
								: undefined
						}
						onClick={onConfirm}
					>
						{text.action}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
