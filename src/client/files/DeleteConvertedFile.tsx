import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { ConvertedFile } from '../../shared/files';
import { PROFILES } from '../../shared/profiles';
import { useTRPC } from '../trpc';
import { ConfirmDelete } from '../ui/ConfirmDelete';
import { formatBytes } from '../videos/format';

// Bin icon on a Files page row: deletes that converted file only, never its source. If the source
// is still in the library, its row goes back to not converted for this profile.
export const DeleteConvertedFile = ({ file }: { file: ConvertedFile }) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const remove = useMutation(trpc.files.delete.mutationOptions());

  return (
    <ConfirmDelete
      label="Delete converted file"
      title={`Delete ${file.name}?`}
      description={
        <>
          The {PROFILES[file.profile].label} file ({formatBytes(file.sizeBytes)}) is permanently
          deleted from the output folder. Its source, if still in the library, is kept. This can't
          be undone.
        </>
      }
      mutation={remove}
      variables={{ profile: file.profile, relativePath: file.relativePath }}
      // The page has no live stream, so fetch the list again.
      onDeleted={() => queryClient.invalidateQueries({ queryKey: trpc.files.list.queryKey() })}
    />
  );
};
