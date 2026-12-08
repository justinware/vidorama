import { IconButton, Tooltip } from '@radix-ui/themes';
import { Server } from 'lucide-react';

import style from './NavControls.module.css';
import type { Page } from './page';
import { PageToggle } from './PageToggle';
import { ICON_SIZE } from './ui/actions';

interface NavControlsProps {
  page: Page;
  onPageChange: (page: Page) => void;
  serverOpen: boolean;
  onServerOpenChange: (open: boolean) => void;
}

// The shell's nav bar slot: the page toggle, and the server details button beside it. The shell
// offers only this centred slot, so on desktop the button hangs off the toggle's right edge
// (absolutely placed) and the toggle itself stays exactly centred.
export const NavControls = ({
  page,
  onPageChange,
  serverOpen,
  onServerOpenChange
}: NavControlsProps) => (
  <div className={style.navControls}>
    <PageToggle page={page} onChange={onPageChange} />
    <Tooltip content="Server details">
      <IconButton
        size="2"
        variant="ghost"
        radius="full"
        color="gray"
        aria-label="Server details"
        aria-expanded={serverOpen}
        className={style.serverButton}
        onClick={() => onServerOpenChange(!serverOpen)}
      >
        <Server size={ICON_SIZE} />
      </IconButton>
    </Tooltip>
  </div>
);
