import { EventEmitter, on } from 'node:events';

import type { LiveUpdate } from '../shared/live';
import { publicProcedure, router } from './trpc';
import { conversionQueue, videoStore } from './videos';

// Every change, relayed as a tagged update, for each open stream to pick up.
const updates = new EventEmitter<{ update: [LiveUpdate] }>();
// One listener per open tab; there's no leak to warn about.
updates.setMaxListeners(0);

videoStore.events.on('change', (library) => updates.emit('update', { kind: 'library', library }));
videoStore.events.on('progress', (progress) =>
  updates.emit('update', { kind: 'progress', progress })
);
conversionQueue.events.on('change', (queue) => updates.emit('update', { kind: 'queue', queue }));

export const liveRouter = router({
  // The current state of each kind straight away, then every change. httpSubscriptionLink
  // reconnects by itself if the stream drops, and reconnecting re-sends the current state.
  onUpdate: publicProcedure.subscription(async function* ({ signal }): AsyncGenerator<LiveUpdate> {
    // Listening starts here, before the current state goes out, so nothing in between is missed.
    const changes = on(updates, 'update', { signal });
    yield { kind: 'library', library: videoStore.snapshot() };
    yield { kind: 'progress', progress: videoStore.progress() };
    yield { kind: 'queue', queue: conversionQueue.snapshot() };
    for await (const [update] of changes) {
      yield update;
    }
  })
});
