"use client";

import { Button } from "@astryxdesign/core/Button";
import { Text } from "@astryxdesign/core/Text";
import { useConfirm } from "@/components/ui/app-dialogs";
import { useSave } from "@/components/use-save";
import { undoImport } from "@/modules/money/actions";

export function UndoImport({ id, account, added }: { id: string; account: string; added: number }) {
  const confirm = useConfirm();
  const { error, pending, save } = useSave();
  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <Button
        label="Remove"
        aria-label={`Remove the import into ${account}`}
        size="sm"
        variant="ghost"
        isLoading={pending}
        onClick={async () => {
          const sure = await confirm({
            title: "Remove this import?",
            body: `${added === 1 ? "Its transaction leaves" : `Its ${added} transactions leave`} ${account}, with any categories you gave them. You can import the file again.`,
            confirmLabel: "Remove",
          });
          if (sure) save(() => undoImport(id));
        }}
      />
      {error && (
        <span role="alert">
          <Text type="supporting">{error}</Text>
        </span>
      )}
    </span>
  );
}
