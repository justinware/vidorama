import { Shell, SingleColumn } from '@ware-square/shell';
import { useMemo, useState } from 'react';

import packageJson from '../../package.json';
import { FilesPage } from './files/FilesPage';
import { useLive } from './live';
import { usePage } from './page';
import { PageToggle } from './PageToggle';
import { QueueDrawer } from './queue/QueueDrawer';
import { EMPTY_QUEUE, QueueContext, QueueDrawerContext } from './queue/useQueue';
import { ViewSlider } from './ui/ViewSlider';
import { ProgressContext, useProgressMap } from './videos/useConversionProgress';
import { VideoTable } from './videos/VideoTable';
import { videosFrom } from './videos/useVideos';

// Shown in the footer and About dialog.
const { version } = packageJson;

export const App = () => {
  const [page, setPage] = usePage();
  const onLibrary = page === 'library';
  // One stream for everything live, shared by the table, the queue drawer and its nav button.
  // Closed on the Files page, which is deliberately static.
  const live = useLive(onLibrary);
  const videos = videosFrom(live);
  const progress = useProgressMap(live.progress);
  const queue = live.queue ?? EMPTY_QUEUE;
  const [queueOpen, setQueueOpen] = useState(false);
  const drawer = useMemo(() => ({ open: queueOpen, setOpen: setQueueOpen }), [queueOpen]);

  return (
    <ProgressContext value={progress}>
      <QueueContext value={queue}>
        <QueueDrawerContext value={drawer}>
          <Shell
            logoLetter="V"
            title="Vidorama"
            tagline={'Download > Convert > Enjoy'}
            description="Video converter and download tool"
            version={version}
            // Footer pinned to the bottom, content scrolling between it and the nav bar (as in
            // Binorama), which is what lets the pages slide without changing height.
            fixedHeight
            // Only the toggle up here, so nothing beside it appears or disappears between pages
            // and shifts it.
            navBarControls={<PageToggle page={page} onChange={setPage} />}
          >
            <SingleColumn>
              {/* Slides in step with the toggle. Both pages stay mounted. */}
              <ViewSlider active={onLibrary ? 0 : 1}>
                <VideoTable {...videos} />
                <FilesPage active={!onLibrary} />
              </ViewSlider>
            </SingleColumn>
            {/* Outside the slider (a fixed drawer inside a moving track would move with it), but
                inside the shell, so it picks up the Radix theme (light/dark, accent). */}
            <QueueDrawer />
          </Shell>
        </QueueDrawerContext>
      </QueueContext>
    </ProgressContext>
  );
};
