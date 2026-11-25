import { createContext, useContext, useMemo } from 'react';

import type { ProfileId } from '../../shared/profiles';
import type { ConversionProgress } from '../../shared/video';

export type ProgressByKey = ReadonlyMap<string, ConversionProgress>;

export const progressKey = (videoId: string, profile: ProfileId) => `${videoId}:${profile}`;

// Live progress of running conversions (from the live stream), keyed by `progressKey`.
export const useProgressMap = (running: ConversionProgress[]): ProgressByKey =>
  useMemo(
    () =>
      new Map(
        running.map((progress) => [progressKey(progress.videoId, progress.profile), progress])
      ),
    [running]
  );

// The table's columns are defined once at module scope, so cells read progress from context
// rather than through props.
export const ProgressContext = createContext<ProgressByKey>(new Map());

export const useProgressFor = (
  videoId: string,
  profile: ProfileId
): ConversionProgress | undefined => useContext(ProgressContext).get(progressKey(videoId, profile));
