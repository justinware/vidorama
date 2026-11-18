// The models shared by server and client. The server owns the library; the client only renders it.

export interface Video {
  // Stable identifier derived from the relative path, so it survives server restarts.
  id: string;
  // File name as it appears on disk, e.g. `Some.Film.2024.mkv`.
  name: string;
  // Path relative to the media folder, e.g. `movies/Some Film (2024)/Some.Film.2024.mkv`.
  relativePath: string;
  // Top-level folder under the media folder (`movies`, `tv`, …); empty for files at the root.
  library: string;
  sizeBytes: number;
  // Epoch millis of when the file arrived in the media folder. Plain numbers keep the SSE payload
  // JSON-safe without a transformer.
  addedAt: number;
}

export interface LibrarySnapshot {
  // Absolute path being watched, shown in the UI so a misconfigured MEDIA_DIR is obvious.
  mediaDir: string;
  // False while the media folder is missing or unreadable (e.g. a drive not mounted yet).
  available: boolean;
  videos: Video[];
}
