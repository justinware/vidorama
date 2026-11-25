import { type ReactNode, useLayoutEffect, useRef } from 'react';

import style from './ViewSlider.module.css';

const { root, track, showSecond, panel } = style;

interface ViewSliderProps {
  // Which of the two views is showing: 0 (left) or 1 (right).
  active: 0 | 1;
  children: [ReactNode, ReactNode];
}

// Two views side by side on a track that slides left and right between them, as Binorama slides
// between its Math and Table views, here sized for whole pages. The slide is a plain CSS
// transform transition, like the shell's SlidingPanel, so the browser runs it on the compositor
// and nothing on the main thread can make it stutter; its timing matches ViewToggle, so it moves
// in step with the toggle that switched it.
//
// Both views are the height of the taller one, so a switch only ever moves along x. Meant for a
// Shell with `fixedHeight`, whose <main> scrolls them both. Both stay mounted, so each keeps its
// state (filter, sorting). The hidden view is `inert`: no focus, clicks or screen reader.
//
// Written to be lifted into @ware-square/components alongside ViewToggle.
export const ViewSlider = ({ active, children }: ViewSliderProps) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const previous = useRef(active);

  // Scrolled down one view, the other would slide in showing whatever is that far down it (often
  // nothing, below a shorter table), so go back to the top first. At the top already, as usual,
  // this does nothing and the slide is purely sideways. Before paint, so it never shows.
  useLayoutEffect(() => {
    if (previous.current === active) {
      return;
    }
    previous.current = active;
    const scroller = rootRef.current?.closest('main');
    if (scroller && scroller.scrollTop > 0) {
      scroller.scrollTop = 0;
    }
    // Narrow screens scroll the page rather than <main>.
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0 });
    }
  }, [active]);

  return (
    <div ref={rootRef} className={root}>
      <div className={active === 1 ? `${track} ${showSecond}` : track}>
        {children.map((child, index) => (
          <div key={index} className={panel} inert={index !== active}>
            {child}
          </div>
        ))}
      </div>
    </div>
  );
};
