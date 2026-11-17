// The one model shared by server and client. The server owns the list; the client only renders it.

export type VideoStatus = 'queued' | 'converting' | 'done' | 'error';

export interface Video {
  // Stable identifier (derived from the source path once the folder watcher lands).
  id: string;
  // Source file name as it appears in the downloads folder, e.g. `Some.Film.2024.mkv`.
  name: string;
  sizeBytes: number;
  // Epoch millis — plain numbers keep the SSE payload JSON-safe without a transformer.
  addedAt: number;
  status: VideoStatus;
  // 0–100 while converting; 100 once done.
  progress: number;
  error?: string;
}
