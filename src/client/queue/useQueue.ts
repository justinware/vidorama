import { useMutation } from '@tanstack/react-query';
import { createContext, useContext } from 'react';

import type { ProfileId } from '../../shared/profiles';
import type { QueueSnapshot } from '../../shared/queue';
import { useTRPC } from '../trpc';

export const EMPTY_QUEUE: QueueSnapshot = { paused: false, entries: [], speeds: {} };

// Provided once near the top, so the table cells and the queue panel share one subscription.
export const QueueContext = createContext<QueueSnapshot>(EMPTY_QUEUE);

export const useQueue = (): QueueSnapshot => useContext(QueueContext);

// Whether the queue drawer is open, so anything (the nav bar button, queuing a batch) can open it.
export interface QueueDrawerState {
  open: boolean;
  setOpen: (open: boolean) => void;
}

export const QueueDrawerContext = createContext<QueueDrawerState>({
  open: false,
  setOpen: () => {}
});

export const useQueueDrawer = (): QueueDrawerState => useContext(QueueDrawerContext);

export interface QueueRequest {
  videoId: string;
  profile: ProfileId;
}

// Everything that changes the queue. Results arrive through the subscriptions, not the responses.
export const useQueueActions = () => {
  const trpc = useTRPC();
  const add = useMutation(trpc.queue.add.mutationOptions());
  const remove = useMutation(trpc.queue.remove.mutationOptions());
  const pause = useMutation(trpc.queue.pause.mutationOptions());
  const resume = useMutation(trpc.queue.resume.mutationOptions());
  const clearFinished = useMutation(trpc.queue.clearFinished.mutationOptions());

  return { add, remove, pause, resume, clearFinished };
};
