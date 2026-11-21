import { useSubscription } from '@trpc/tanstack-react-query';
import { createContext, useContext, useMemo } from 'react';

import type { ProfileId } from '../../shared/profiles';
import type { ConversionProgress } from '../../shared/video';
import { useTRPC } from '../trpc';

export type ProgressByKey = ReadonlyMap<string, ConversionProgress>;

export const progressKey = (videoId: string, profile: ProfileId) => `${videoId}:${profile}`;

// Live progress of running conversions, keyed by `progressKey`. Separate from the library
// subscription so a big library isn't re-sent every second.
export const useConversionProgress = (): ProgressByKey => {
  const trpc = useTRPC();
  const { data } = useSubscription(trpc.videos.onProgress.subscriptionOptions());

  return useMemo(() => {
    const running: ConversionProgress[] = data ?? [];
    return new Map(
      running.map((progress) => [progressKey(progress.videoId, progress.profile), progress])
    );
  }, [data]);
};

// The table's columns are defined once at module scope, so cells read progress from context
// rather than through props.
export const ProgressContext = createContext<ProgressByKey>(new Map());

export const useProgressFor = (
  videoId: string,
  profile: ProfileId
): ConversionProgress | undefined => useContext(ProgressContext).get(progressKey(videoId, profile));
