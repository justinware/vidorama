import { useSubscription } from '@trpc/tanstack-react-query';

import type { Video } from '../../shared/video';
import { useTRPC } from '../trpc';

// Module-scope fallback: a fresh `[]` each render would invalidate the table's row models.
const NO_VIDEOS: Video[] = [];

export interface VideosState {
  videos: Video[];
  // True until the first snapshot arrives.
  loading: boolean;
  // Lost (or never made) the connection to the server.
  error: string | null;
  // Media folder the server watches, and whether it's currently there. Null until connected.
  mediaDir: string | null;
  available: boolean;
}

// Live view of the server's library. The subscription delivers a full snapshot on connect and
// after every change, and httpSubscriptionLink reconnects on its own if the stream drops.
export const useVideos = (): VideosState => {
  const trpc = useTRPC();
  const { data, status, error } = useSubscription(trpc.videos.onChange.subscriptionOptions());

  return {
    videos: data?.videos ?? NO_VIDEOS,
    loading: data === undefined && status !== 'error',
    error: error?.message ?? null,
    mediaDir: data?.mediaDir ?? null,
    available: data?.available ?? false
  };
};
