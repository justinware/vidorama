import { useMutation } from '@tanstack/react-query';
import { useSubscription } from '@trpc/tanstack-react-query';
import { createContext, useContext } from 'react';

import type { ProfileId } from '../../shared/profiles';
import type { QueueSnapshot } from '../../shared/queue';
import { useTRPC } from '../trpc';

const EMPTY_QUEUE: QueueSnapshot = { paused: false, entries: [], speeds: {} };

// Live view of the server's conversion queue.
export const useQueueSnapshot = (): QueueSnapshot => {
  const trpc = useTRPC();
  const { data } = useSubscription(trpc.queue.onChange.subscriptionOptions());
  return data ?? EMPTY_QUEUE;
};

// Provided once near the top, so the table cells and the queue panel share one subscription.
export const QueueContext = createContext<QueueSnapshot>(EMPTY_QUEUE);

export const useQueue = (): QueueSnapshot => useContext(QueueContext);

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
