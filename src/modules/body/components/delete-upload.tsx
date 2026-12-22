"use client";

import { Trash2 } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { IconButton } from "@astryxdesign/core/IconButton";
import { useConfirm } from "@/components/ui/app-dialogs";
import { useSave } from "@/components/use-save";
import { deleteUpload } from "@/modules/body/actions";

/** Takes back an activity that came from a file. A watch's are Garmin's to delete. */
export function DeleteUpload({ id }: { id: string }) {
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  async function remove() {
    const sure = await confirm({
      title: "Delete this activity?",
      body: "It leaves Body for good, and your fitness is worked out again without it.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (sure) save(() => deleteUpload(id), "/body/activities");
  }
  return (
    <>
      <IconButton
        label="Delete activity"
        variant="ghost"
        icon={<Trash2 className="h-4 w-4" />}
        isDisabled={pending}
        onClick={() => void remove()}
      />
      {error && <Banner status="error" title={error} />}
    </>
  );
}
