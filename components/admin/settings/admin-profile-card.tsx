"use client";

import { useMutation } from "convex/react";
import { Check, Pen } from "lucide-react";
import { toast } from "sonner";
import AvatarUpload from "@/components/ui/avatar-upload";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/convex/_generated/api";
import { useNameEditor } from "@/hooks/use-name-editor";

export function AdminProfileCard({
	user,
}: {
	user: { name: string; email: string; imageUrl?: string };
}) {
	const updateUserName = useMutation(api.users.updateUserName);
	const nameEditor = useNameEditor(user.name);

	const handleNameSave = async () => {
		if (nameEditor.draft === null) return;

		try {
			if (nameEditor.draft !== user.name) {
				await updateUserName({ name: nameEditor.draft });
			}

			nameEditor.stop();
			toast.success("Name updated");
		} catch (error) {
			console.error(error);
			toast.error("Could not update your name");
		}
	};

	return (
		<Card className="p-6 sm:p-8">
			<div className="flex flex-col gap-8 sm:flex-row sm:gap-12">
				<div className="flex-1 space-y-6">
					<div className="space-y-2">
						<Label htmlFor="profile-name">Name</Label>
						<div className="flex gap-2">
							<Input
								id="profile-name"
								disabled={!nameEditor.isEditing}
								value={nameEditor.value}
								onChange={(event) => nameEditor.change(event.target.value)}
							/>
							<Button
								size="icon"
								variant={nameEditor.isEditing ? "default" : "outline"}
								onClick={
									nameEditor.isEditing ? handleNameSave : nameEditor.start
								}
								aria-label={nameEditor.isEditing ? "Save name" : "Edit name"}
							>
								{nameEditor.isEditing ? (
									<Check className="h-4 w-4" />
								) : (
									<Pen className="h-4 w-4" />
								)}
							</Button>
						</div>
					</div>
					<div className="space-y-2">
						<Label htmlFor="profile-email">Email</Label>
						<Input id="profile-email" value={user.email} disabled className="bg-muted" />
					</div>
				</div>
				<div className="flex flex-col items-center gap-4">
					<p className="text-sm font-medium text-muted-foreground">
						Profile photo
					</p>
					<AvatarUpload imageUrl={user.imageUrl} />
				</div>
			</div>
		</Card>
	);
}
