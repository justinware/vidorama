import { useSubscription } from '@trpc/tanstack-react-query';

import type { Video } from '../../shared/video';
import { useTRPC } from '../trpc';

// Module-scope fallback: a fresh `[]` each render would invalidate the table's row models.
const NO_VIDEOS: Video[] = [];

export interface VideosState {
  videos: Video[];
  // True until the first snapshot arrives.
  loading: boolean;
  error: string | null;
}

// Live view of the server's video list. The subscription delivers a full snapshot on connect and
// after every change, and httpSubscriptionLink reconnects on its own if the stream drops.
export const useVideos = (): VideosState => {
  const trpc = useTRPC();
  const subscription = useSubscription(trpc.videos.onChange.subscriptionOptions());

  return {
    videos: subscription.data ?? NO_VIDEOS,
    loading: subscription.data === undefined && subscription.status !== 'error',
    error: subscription.error?.message ?? null
  };
};
