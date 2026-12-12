"use client";

import { useMutation } from "convex/react";
import { Check, Pen } from "lucide-react";
import { toast } from "sonner";
import AvatarUpload from "@/components/ui/avatar-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/convex/_generated/api";
import { useNameEditor } from "@/hooks/use-name-editor";
import { getConvexErrorMessage } from "@/lib/convex-error";

export function StudentProfileSection({
	user,
}: {
	user: { name: string; email: string; imageUrl?: string };
}) {
	const updateUserName = useMutation(api.users.updateUserName);
	const nameEditor = useNameEditor(user.name);

	const handleEditClick = (e: React.MouseEvent) => {
		e.preventDefault();
		nameEditor.start();
	};

	const handleSubmit = (e: React.MouseEvent) => {
		e.preventDefault();

		if (nameEditor.draft === null) return;

		if (nameEditor.draft !== user.name) {
			updateUserName({ name: nameEditor.draft }).then(
				() => toast.success("Your name has been successfully updated!"),
				(cause: unknown) => {
					console.error(cause);
					toast.error(
						getConvexErrorMessage(cause, "Something went wrong, please try again."),
					);
				},
			);
		}

		nameEditor.stop();
	};

	return (
		<div className="flex flex-col-reverse gap-6 p-4 sm:flex-row sm:gap-12">
			<div className="min-w-0 flex-1 space-y-6">
				<div className="space-y-2">
					<Label
						htmlFor="profile-name"
						className="text-sm font-medium text-muted-foreground"
					>
						Name
					</Label>
					<div className="flex flex-row gap-2">
						<Input
							id="profile-name"
							className="flex-1"
							disabled={!nameEditor.isEditing}
							value={nameEditor.value}
							onChange={(e) => nameEditor.change(e.target.value)}
						/>
						{!nameEditor.isEditing ? (
							<Button
								size="icon"
								variant="outline"
								aria-label="Edit name"
								onClick={handleEditClick}
							>
								<Pen className="h-4 w-4" />
							</Button>
						) : (
							<Button
								size="icon"
								aria-label="Save name"
								className="bg-ok text-surface hover:bg-ok/90"
								onClick={handleSubmit}
							>
								<Check className="h-4 w-4" />
							</Button>
						)}
					</div>
				</div>
				<div className="space-y-2">
					<Label
						htmlFor="profile-email"
						className="text-sm font-medium text-muted-foreground"
					>
						Email
					</Label>
					<Input
						id="profile-email"
						value={user.email}
						disabled
						className="cursor-not-allowed bg-muted"
					/>
				</div>
			</div>
			<div className="flex flex-col items-center space-y-3 sm:pt-1">
				<p className="text-sm font-medium text-muted-foreground">
					Update your photo
				</p>
				<AvatarUpload imageUrl={user.imageUrl} />
			</div>
		</div>
	);
}
