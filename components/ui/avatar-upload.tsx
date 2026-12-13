"use client";

import { type ChangeEvent, useState } from "react";
import { TrashIcon, UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import { api } from "@/convex/_generated/api";
import { useMutation } from "convex/react";
import type { Id } from "@/convex/_generated/dataModel";
import { getConvexErrorMessage } from "@/lib/convex-error";

const AVATAR_TYPES_THE_SERVER_ACCEPTS = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
];

const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

export default function AvatarUpload({ imageUrl }: { imageUrl?: string }) {
  const generateUploadUrl = useMutation(api.users.generateUploadUrl);
  const updateUserAvatar = useMutation(api.users.updateUserAvatar);
  const deleteUserAvatar = useMutation(api.users.deleteUserAvatar);
  const [problem, setProblem] = useState<string | null>(null);

  const handleAvatarUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) return;

    setProblem(null);

    if (!AVATAR_TYPES_THE_SERVER_ACCEPTS.includes(file.type)) {
      setProblem("Choose a PNG, JPEG, GIF or WebP image.");

      return;
    }

    if (file.size > AVATAR_MAX_BYTES) {
      setProblem("Photos must be 5 MB or smaller.");

      return;
    }

    try {
      const postUrl = await generateUploadUrl();

      const result = await fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!result.ok) throw new Error(`Upload failed: ${result.statusText}`);

      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      const { storageId } = (await result.json()) as {
        storageId: Id<"_storage">;
      };

      await updateUserAvatar({ storageId });
    } catch (err) {
      console.error("Error uploading avatar:", err);
      setProblem(
        getConvexErrorMessage(err, "Couldn't upload your photo. Try again."),
      );
    }
  };

  const handleAvatarDelete = async () => {
    try {
      await deleteUserAvatar();
    } catch (err) {
      console.error("Error deleting avatar:", err);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div data-slot="avatar-upload" className="relative size-32">
        <div className="relative size-full overflow-hidden rounded-full">
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt="User Avatar"
              width={128}
              height={128}
              className="w-full h-full object-cover"
              style={{ aspectRatio: "128/128", objectFit: "cover" }}
            />
          ) : (
            <div className="absolute inset-0 bg-muted/50 flex items-center justify-center">
              <UploadIcon className="w-8 h-8 text-muted-foreground" />
            </div>
          )}
          <input
            type="file"
            aria-label="Upload profile photo"
            accept={AVATAR_TYPES_THE_SERVER_ACCEPTS.join(",")}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            onChange={(event) => void handleAvatarUpload(event)}
          />
        </div>
        {imageUrl && (
          <Button
            variant="outline"
            size="icon"
            aria-label="Remove photo"
            className="absolute -right-1 -bottom-1 rounded-full bg-surface"
            onClick={() => void handleAvatarDelete()}
          >
            <TrashIcon className="w-5 h-5 text-muted-foreground" />
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="max-w-48 text-center text-sm text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}
