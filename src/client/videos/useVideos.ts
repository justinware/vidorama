import type { Video } from '../../shared/video';
import type { LiveState } from '../live';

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

// The library as the table needs it, from the live stream.
export const videosFrom = ({ library, error }: LiveState): VideosState => ({
  videos: library?.videos ?? NO_VIDEOS,
  loading: library === undefined && error === null,
  error,
  mediaDir: library?.mediaDir ?? null,
  available: library?.available ?? false
});
