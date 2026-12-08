import { useMutation } from '@tanstack/react-query';

import { PROFILE_IDS, PROFILES } from '../../shared/profiles';
import type { Video } from '../../shared/video';
import { useTRPC } from '../trpc';
import { ConfirmDelete } from '../ui/ConfirmDelete';
import { formatBytes } from './format';

// Bin icon at the end of a row, to free the space a source takes once it's been converted. Deletes
// the source only: converted files stay, downloadable from the Files page (which has its own bin
// for those).
export const DeleteVideo = ({ video }: { video: Video }) => {
  const trpc = useTRPC();
  const remove = useMutation(trpc.videos.delete.mutationOptions());

  const converted = PROFILE_IDS.filter((profile) => video.outputs[profile]?.status === 'done');
  const busy = PROFILE_IDS.some((profile) => {
    const status = video.outputs[profile]?.status;
    return status === 'queued' || status === 'converting';
  });

  let kept = '';
  if (converted.length > 0) {
    const names = converted.map((profile) => PROFILES[profile].label).join(' and ');
    const plural = converted.length > 1;
    kept = ` Its converted ${names} file${plural ? 's are' : ' is'} kept, on the Files page.`;
  }

  return (
    <ConfirmDelete
      label="Delete source file"
      title={`Delete ${video.name}?`}
      description={
        <>
          The source file ({formatBytes(video.sizeBytes)}) is permanently deleted from the media
          folder.{kept}
          {busy && ' Its queued conversions are cancelled.'} This can't be undone.
        </>
      }
      mutation={remove}
      variables={{ videoId: video.id }}
    />
  );
};
