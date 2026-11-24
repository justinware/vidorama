import { Shell, SingleColumn } from '@ware-square/shell';

import packageJson from '../../package.json';
import { QueueContext, useQueueSnapshot } from './queue/useQueue';
import { ProgressContext, useConversionProgress } from './videos/useConversionProgress';
import { VideoTable } from './videos/VideoTable';
import { useVideos } from './videos/useVideos';

// Shown in the footer and About dialog.
const { version } = packageJson;

export const App = () => {
  const videos = useVideos();
  // One subscription each, shared by the table rows and the queue panel.
  const progress = useConversionProgress();
  const queue = useQueueSnapshot();

  return (
    <Shell
      logoLetter="V"
      title="Vidorama"
      tagline={'Download > Convert > Enjoy'}
      description="Video converter and download tool"
      version={version}
    >
      <SingleColumn>
        <ProgressContext value={progress}>
          <QueueContext value={queue}>
            <VideoTable {...videos} />
          </QueueContext>
        </ProgressContext>
      </SingleColumn>
    </Shell>
  );
};
