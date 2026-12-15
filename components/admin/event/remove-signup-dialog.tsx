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
import { removalWording } from "@/lib/signup-removal";
import type { EventSignup } from "@/lib/types";

interface RemoveSignupDialogProps {
	signup: EventSignup | null;
	onCancel: () => void;
	onConfirm: () => void;
}

export function RemoveSignupDialog({
	signup,
	onCancel,
	onConfirm,
}: RemoveSignupDialogProps) {
	return (
		<AlertDialog
			open={signup !== null}
			onOpenChange={(open) => !open && onCancel()}
		>
			{signup && (
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{removalWording(signup.status).title}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{removalWording(signup.status).description}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							onClick={onConfirm}
							className="bg-destructive hover:bg-destructive/90"
						>
							{removalWording(signup.status).confirmLabel}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			)}
		</AlertDialog>
	);
}
