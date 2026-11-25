import { Button, Tooltip } from '@radix-ui/themes';
import { ListVideo } from 'lucide-react';
import { useContext } from 'react';

import { ICON_SIZE } from '../ui/actions';
import { ProgressContext } from '../videos/useConversionProgress';
import { summariseQueue } from './summary';
import { useQueue, useQueueDrawer } from './useQueue';

// Opens the queue drawer; at the end of the library's filter row, beside the batch buttons. While
// anything is waiting or converting it shows how far through the queue is (`3/13`), with the full
// summary in the tooltip.
export const QueueButton = () => {
  const queue = useQueue();
  const progress = useContext(ProgressContext);
  const { open, setOpen } = useQueueDrawer();
  const summary = summariseQueue(queue, progress);
  const position = summary.active > 0 ? `${summary.finished}/${queue.entries.length}` : null;

  return (
    <Tooltip content={summary.text}>
      <Button
        size="2"
        variant="soft"
        color="gray"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        <ListVideo size={ICON_SIZE} />
        Queue{position && ` · ${position}`}
      </Button>
    </Tooltip>
  );
};
