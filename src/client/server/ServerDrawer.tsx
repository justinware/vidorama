import { Badge, Box, Callout, Code, Flex, Spinner, Text } from '@radix-ui/themes';
import { useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { Fragment } from 'react';

import { PROFILES } from '../../shared/profiles';
import type { SystemSection, SystemSetting } from '../../shared/system';
import { useTRPC } from '../trpc';
import { Drawer } from '../ui/Drawer';
import style from './ServerDrawer.module.css';

// Wide enough for a setting per line, paths included.
const SERVER_DRAWER_WIDTH = 760;

// Paths may only wrap after a slash (`/home/dockeruser/` | `docker/data/media`), never mid-name.
const breakablePath = (value: string) =>
  value.startsWith('/')
    ? value.split('/').map((part, index) => (
        <Fragment key={index}>
          {index > 0 && '/'}
          {index > 0 && <wbr />}
          {part}
        </Fragment>
      ))
    : value;

// One line per setting: what it is, its value, and the variable behind it (marked when left at
// its default). A warning, if any, runs underneath across the value and variable columns.
const Row = ({ setting }: { setting: SystemSetting }) => (
  <>
    <Text size="2" color="gray" className={style.label}>
      {setting.label}
    </Text>
    <Text size="2" className={style.value}>
      {breakablePath(setting.value)}
    </Text>
    <Flex align="center" justify="end" gap="2" className={style.env}>
      {setting.env && (
        <Code size="1" variant="ghost" color="gray">
          {setting.env}
        </Code>
      )}
      {setting.isDefault && (
        <Badge size="1" color="gray" variant="soft">
          default
        </Badge>
      )}
    </Flex>
    {setting.warning && (
      <Text size="1" color="amber" className={style.warning}>
        <TriangleAlert size={12} />
        {setting.warning}
      </Text>
    )}
  </>
);

const Section = ({ section }: { section: SystemSection }) => (
  <section className={style.section}>
    <Text as="div" size="1" weight="bold" className={style.heading}>
      {section.title}
    </Text>
    <div className={style.grid}>
      {section.settings.map((setting) => (
        <Row key={setting.label} setting={setting} />
      ))}
    </div>
  </section>
);

// Everything the server is running with, from the nav bar's server button: the environment
// settings (with the variable behind each, and whether it's left at its default) and what startup
// made of them, such as which encoder each profile really uses.
export const ServerDrawer = ({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const trpc = useTRPC();
  // Fetched (again) each time the drawer opens, so it's never stale for long.
  const { data, error } = useQuery({
    ...trpc.system.info.queryOptions(),
    enabled: open
  });

  let content;
  if (error) {
    content = (
      <Callout.Root color="red" mt="2">
        <Callout.Icon>
          <TriangleAlert size={16} />
        </Callout.Icon>
        <Callout.Text>Couldn't load the server details: {error.message}</Callout.Text>
      </Callout.Root>
    );
  } else if (!data) {
    content = (
      <Flex justify="center" mt="6">
        <Spinner size="2" />
      </Flex>
    );
  } else {
    const profiles: SystemSection = {
      title: 'Profiles',
      settings: data.profiles.map(({ profile, summary }) => ({
        label: PROFILES[profile].label,
        value: summary
      }))
    };
    content = (
      <Flex direction="column" gap="5" mt="2">
        {[...data.sections, profiles].map((section) => (
          <Section key={section.title} section={section} />
        ))}
      </Flex>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Server" width={SERVER_DRAWER_WIDTH}>
      <Box px="4" pb="5">
        {content}
      </Box>
    </Drawer>
  );
};
