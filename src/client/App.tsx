import { Shell, SingleColumn } from '@ware-square/shell';

import packageJson from '../../package.json';
import { VideoTable } from './videos/VideoTable';
import { useVideos } from './videos/useVideos';

// Shown in the footer and About dialog.
const { version } = packageJson;

export const App = () => {
  const videos = useVideos();

  return (
    <Shell
      logoLetter="V"
      title="Vidorama"
      tagline={'Download > Convert > Enjoy'}
      description="Video converter and download tool"
      version={version}
    >
      <SingleColumn>
        <VideoTable {...videos} />
      </SingleColumn>
    </Shell>
  );
};
