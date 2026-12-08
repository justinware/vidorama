// What the server is running with, for the About dialog: a read-only, at-a-glance view of the
// environment-driven settings and what startup made of them (e.g. whether VA-API really works).

import type { ProfileId } from './profiles';

// One setting. `env` names the variable that controls it; `isDefault` says it wasn't set, so the
// built-in default applies.
export interface SystemSetting {
  label: string;
  value: string;
  env?: string;
  isDefault?: boolean;
  // Something worth drawing attention to, e.g. a requested GPU encoder that didn't work.
  warning?: string;
}

export interface SystemSection {
  title: string;
  settings: SystemSetting[];
}

export interface ProfileEncoding {
  profile: ProfileId;
  // e.g. "x264 · CRF 23 · ≤1.3 Mbps · 720p" or "VA-API · QP 23 · 1080p".
  summary: string;
}

export interface SystemInfo {
  sections: SystemSection[];
  profiles: ProfileEncoding[];
}
