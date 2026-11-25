import { useSubscription } from '@trpc/tanstack-react-query';
import { useState } from 'react';

import type { LiveUpdate } from '../shared/live';
import type { QueueSnapshot } from '../shared/queue';
import type { ConversionProgress, LibrarySnapshot } from '../shared/video';
import { useTRPC } from './trpc';

export interface LiveState {
  // Undefined until the first of each arrives.
  library?: LibrarySnapshot;
  progress: ConversionProgress[];
  queue?: QueueSnapshot;
  // Lost (or never made) the connection to the server.
  error: string | null;
}

const NO_PROGRESS: ConversionProgress[] = [];

const apply = (state: Omit<LiveState, 'error'>, update: LiveUpdate) => {
  switch (update.kind) {
    case 'library':
      return { ...state, library: update.library };
    case 'progress':
      return { ...state, progress: update.progress };
    case 'queue':
      return { ...state, queue: update.queue };
  }
};

// The page's one live stream from the server (see shared/live.ts for why it's only one), kept
// as the latest value of each kind. While not `enabled` the stream is closed; reopening it
// re-sends the current state of everything.
export const useLive = (enabled: boolean): LiveState => {
  const trpc = useTRPC();
  const [state, setState] = useState<Omit<LiveState, 'error'>>({ progress: NO_PROGRESS });
  const { error } = useSubscription(
    trpc.live.onUpdate.subscriptionOptions(undefined, {
      enabled,
      onData: (update) => setState((current) => apply(current, update))
    })
  );

  return { ...state, error: error?.message ?? null };
};
