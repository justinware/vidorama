import { AlertDialog, Button, Flex, IconButton, Tooltip } from '@radix-ui/themes';
import { Download, X } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

// Small actions used inside table rows and queue entries: ghost icon buttons with tooltips, light
// enough to read as part of the data rather than calls to action.

export const ICON_SIZE = 16;

interface ActionButtonProps extends Omit<ComponentProps<typeof IconButton>, 'children'> {
  // Shown as the tooltip and used as the accessible name.
  label: string;
  icon: ReactNode;
}

export const ActionButton = ({ label, icon, ...props }: ActionButtonProps) => (
  <Tooltip content={label}>
    <IconButton size="2" variant="ghost" aria-label={label} {...props}>
      {icon}
    </IconButton>
  </Tooltip>
);

// A plain link styled as an icon button, so the browser handles the download itself (progress,
// resuming, "Save to Files" on an iPad) and right-click "Download Linked File" works too.
export const DownloadLink = ({ href, label }: { href: string; label: string }) => (
  <Tooltip content={label}>
    <IconButton asChild size="2" variant="ghost">
      <a href={href} download aria-label={label}>
        <Download size={ICON_SIZE} />
      </a>
    </IconButton>
  </Tooltip>
);

// Asks first: stopping a running conversion throws away the work done so far.
export const ConfirmStop = ({ fileName, onStop }: { fileName: string; onStop: () => void }) => (
  <AlertDialog.Root>
    <Tooltip content="Stop converting">
      <AlertDialog.Trigger>
        <IconButton size="2" variant="ghost" color="gray" aria-label="Stop converting">
          <X size={ICON_SIZE} />
        </IconButton>
      </AlertDialog.Trigger>
    </Tooltip>
    <AlertDialog.Content maxWidth="420px">
      <AlertDialog.Title>Stop converting?</AlertDialog.Title>
      <AlertDialog.Description size="2">
        {fileName} will go back to not converted, and the progress so far is lost.
      </AlertDialog.Description>
      <Flex gap="3" mt="4" justify="end">
        <AlertDialog.Cancel>
          <Button variant="soft" color="gray">
            Keep converting
          </Button>
        </AlertDialog.Cancel>
        <AlertDialog.Action>
          <Button color="red" onClick={onStop}>
            Stop
          </Button>
        </AlertDialog.Action>
      </Flex>
    </AlertDialog.Content>
  </AlertDialog.Root>
);
