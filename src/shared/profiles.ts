// Output profiles a video can be converted to. The encoder settings behind each live server-side
// in src/server/convert/profiles.ts; this is just what the UI needs to show them.

export const PROFILE_IDS = ['kids', 'ours'] as const;

export type ProfileId = (typeof PROFILE_IDS)[number];

export interface ProfileInfo {
  label: string;
  summary: string;
}

export const PROFILES: Record<ProfileId, ProfileInfo> = {
  kids: { label: 'Kids', summary: '720p · older iPads' },
  ours: { label: 'Ours', summary: '1080p · iPad 11th Gen' }
};

export const isProfileId = (value: string): value is ProfileId =>
  (PROFILE_IDS as readonly string[]).includes(value);
