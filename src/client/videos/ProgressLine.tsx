import { Flex, Progress, Text } from '@radix-ui/themes';

import type { ProfileId } from '../../shared/profiles';
import { useQueue } from '../queue/useQueue';
import { formatEta } from './format';
import { useProgressFor } from './useConversionProgress';

// Progress bar plus "42% · 12m left" (or "Paused") for one running conversion.
export const ProgressLine = ({ videoId, profile }: { videoId: string; profile: ProfileId }) => {
  const progress = useProgressFor(videoId, profile);
  const { paused } = useQueue();
  const percent = Math.floor((progress?.fraction ?? 0) * 100);
  const eta = progress?.etaSeconds;

  let detail = `${percent}%`;
  if (paused) {
    detail += ' · Paused';
  } else if (eta != null) {
    detail += ` · ${formatEta(eta)} left`;
  }

  return (
    <Flex direction="column" gap="1" flexGrow="1">
      <Progress
        value={percent}
        size="2"
        color={paused ? 'gray' : undefined}
        aria-label={`Converting, ${percent}%`}
      />
      <Text size="1" color="gray" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {detail}
      </Text>
    </Flex>
  );
};
