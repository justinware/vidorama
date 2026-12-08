import { Heading, IconButton, ScrollArea } from '@radix-ui/themes';
import { X } from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect, useId, useRef } from 'react';

import { ICON_SIZE } from './actions';
import style from './Drawer.module.css';

const { overlay, drawer, open: openClass, header, controls: controlsClass, body } = style;

interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  // Fixed between the header and the scrolling body, e.g. the queue's progress and buttons.
  controls?: ReactNode;
  // The scrolling body.
  children: ReactNode;
  // In CSS pixels at 100% text scale (it grows and shrinks with it). Never wider than the window.
  width?: number;
}

const DEFAULT_WIDTH = 480;

// A panel that slides in from the right over a dimmed page: the queue, the server details.
//
// Always mounted, and slid in and out (with the backdrop faded) by CSS transitions alone, like the
// shell's SlidingPanel: opening it only flips a class, so the browser animates it on the
// compositor with nothing to do first. (A Radix modal Dialog mounted it on open, then locked
// page scrolling by restyling the whole document, both tables included, before the slide could
// start.) Closed, it's inert: out of the tab order and hidden from screen readers.
export const Drawer = ({
  open,
  onOpenChange,
  title,
  controls,
  children,
  width = DEFAULT_WIDTH
}: DrawerProps) => {
  const titleId = useId();
  const drawerRef = useRef<HTMLElement>(null);
  // What had focus before opening (normally the button that opened it), to hand it back on closing.
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      // Back to where it came from, if focus was still in the drawer.
      if (drawerRef.current?.contains(document.activeElement)) {
        returnFocus.current?.focus({ preventScroll: true });
      }
      return;
    }
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // The drawer itself rather than its first button, which would pop that button's tooltip.
    drawerRef.current?.focus({ preventScroll: true });

    // Escape closes it, unless something on top (a tooltip, a confirmation) took the key.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  return (
    <>
      <div
        className={open ? `${overlay} ${openClass}` : overlay}
        onClick={() => onOpenChange(false)}
        aria-hidden
      />
      <aside
        ref={drawerRef}
        className={open ? `${drawer} ${openClass}` : drawer}
        role="dialog"
        aria-labelledby={titleId}
        tabIndex={-1}
        inert={!open}
        style={{ '--drawer-width': `${width}px` } as CSSProperties}
      >
        {/* Same header as the shell's settings panel, so every sub-screen reads alike. */}
        <div className={header}>
          <Heading as="h2" size="6" id={titleId}>
            {title}
          </Heading>
          <IconButton
            size="1"
            variant="ghost"
            radius="full"
            aria-label="Close"
            onClick={() => onOpenChange(false)}
          >
            <X size={ICON_SIZE} />
          </IconButton>
        </div>
        {controls && <div className={controlsClass}>{controls}</div>}
        <ScrollArea type="auto" scrollbars="vertical" className={body}>
          {children}
        </ScrollArea>
      </aside>
    </>
  );
};
