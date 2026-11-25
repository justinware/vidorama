import { VIEW_A, VIEW_B, ViewToggle } from '@ware-square/shell';
import { Clapperboard, FolderDown } from 'lucide-react';

import type { Page } from './page';

// The shell's view toggle in the nav bar, switching between the library and the converted files.
export const PageToggle = ({ page, onChange }: { page: Page; onChange: (page: Page) => void }) => (
  <ViewToggle
    viewA={{ icon: Clapperboard, tooltip: 'Show the library' }}
    viewB={{ icon: FolderDown, tooltip: 'Show converted files' }}
    value={page === 'files' ? VIEW_B : VIEW_A}
    onChange={(view) => onChange(view === VIEW_B ? 'files' : 'library')}
  />
);
