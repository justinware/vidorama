import { AlertDialog, Button, Flex, IconButton, Text, Tooltip } from '@radix-ui/themes';
import type { UseMutationResult } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { ICON_SIZE } from './actions';

interface ConfirmDeleteProps<TVariables> {
  // Tooltip and accessible name of the bin button.
  label: string;
  title: ReactNode;
  // Exactly what goes (and what stays), since it can't be undone.
  description: ReactNode;
  mutation: UseMutationResult<unknown, { message: string }, TVariables>;
  variables: TVariables;
  onDeleted?: () => void;
}

// A bin icon that asks before deleting a file for good, and shows why if it couldn't.
export const ConfirmDelete = <TVariables,>({
  label,
  title,
  description,
  mutation,
  variables,
  onDeleted
}: ConfirmDeleteProps<TVariables>) => {
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        mutation.reset();
      }}
    >
      <Tooltip content={label}>
        <AlertDialog.Trigger>
          <IconButton size="2" variant="ghost" color="gray" aria-label={label}>
            <Trash2 size={ICON_SIZE} />
          </IconButton>
        </AlertDialog.Trigger>
      </Tooltip>
      <AlertDialog.Content maxWidth="460px">
        <AlertDialog.Title>{title}</AlertDialog.Title>
        <AlertDialog.Description size="2">{description}</AlertDialog.Description>
        {mutation.error && (
          <Text as="p" size="2" color="red" mt="3">
            {mutation.error.message}
          </Text>
        )}
        <Flex gap="3" mt="4" justify="end">
          <AlertDialog.Cancel>
            <Button variant="soft" color="gray">
              Keep it
            </Button>
          </AlertDialog.Cancel>
          {/* Not AlertDialog.Action, which would close before a failure could be shown. */}
          <Button
            color="red"
            loading={mutation.isPending}
            onClick={() =>
              mutation.mutate(variables, {
                onSuccess: () => {
                  setOpen(false);
                  onDeleted?.();
                }
              })
            }
          >
            Delete
          </Button>
        </Flex>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );
};
