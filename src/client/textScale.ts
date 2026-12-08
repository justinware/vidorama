import { useState } from 'react';

import './textScale.css';

// How big the whole UI is drawn, chosen per browser (saved in localStorage), so a high-DPI laptop
// running its desktop at 200% can shrink it while every other device stays at 100%. Set as a CSS
// variable on <html> that textScale.css hands to Radix Themes' `--scaling`, which every Radix size
// (text, spacing, controls) and the shell's own sizes are multiplied by.

export const TEXT_SCALES = [80, 85, 90, 95, 100, 105, 110] as const;

export type TextScale = (typeof TEXT_SCALES)[number];

const DEFAULT_SCALE: TextScale = 100;
const STORAGE_KEY = 'vidorama-text-scale';

const readSaved = (): TextScale => {
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    const known = (TEXT_SCALES as readonly number[]).includes(saved);
    return known ? (saved as TextScale) : DEFAULT_SCALE;
  } catch {
    return DEFAULT_SCALE;
  }
};

const apply = (scale: TextScale) => {
  document.documentElement.style.setProperty('--app-scaling', String(scale / 100));
};

// Called before the first render, so a scaled browser never flashes at 100% first.
export const applySavedTextScale = () => apply(readSaved());

export const useTextScale = (): [TextScale, (scale: TextScale) => void] => {
  const [scale, setScale] = useState(readSaved);
  const change = (next: TextScale) => {
    setScale(next);
    apply(next);
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Private browsing or storage full: it still applies until the page is reloaded.
    }
  };
  return [scale, change];
};
