import { Select } from '@radix-ui/themes';
import { SettingsRow } from '@ware-square/shell';

import { TEXT_SCALES, type TextScale, useTextScale } from './textScale';

// A row in the shell's settings menu: scales the whole UI for this browser only.
export const TextScaleSetting = () => {
  const [scale, setScale] = useTextScale();
  return (
    <SettingsRow label="Text scale">
      <Select.Root
        size="1"
        value={String(scale)}
        onValueChange={(value) => setScale(Number(value) as TextScale)}
      >
        <Select.Trigger aria-label="Text scale" />
        <Select.Content position="popper">
          {TEXT_SCALES.map((option) => (
            <Select.Item key={option} value={String(option)}>
              {option}%
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Root>
    </SettingsRow>
  );
};
