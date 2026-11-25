import type { QueueSnapshot } from './queue';
import type { ConversionProgress, LibrarySnapshot } from './video';

// Everything the page shows live, over one server-sent-events stream. One stream rather than one
// per kind matters: over plain http a browser allows only six connections per server across all
// tabs, and each open stream holds one for as long as the page is open. With a stream per kind, a
// couple of open tabs used them all, and downloads then waited forever for a free connection.
//
// Kinds still arrive separately, so the library isn't re-sent with every progress tick.
export type LiveUpdate =
  | { kind: 'library'; library: LibrarySnapshot }
  | { kind: 'progress'; progress: ConversionProgress[] }
  | { kind: 'queue'; queue: QueueSnapshot };
