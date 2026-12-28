import { useState } from 'react';

import type { ReminderSetting } from '../../core/stores/device.store';
import { formatHour } from '../../core/utils/date';
import { Row } from '../../design-system/Row';
import { Toggle } from '../../design-system/Toggle';
import { TimePicker } from '../TimePicker';

interface ReminderRowsProps {
  title: string;
  sub: string;
  /** 시각이 무엇의 시각인지 */
  timeLabel: string;
  /** 켜져 보이는지. 기기에서 알림을 막아 두었으면 골라 둔 값과 다르다. */
  on: boolean;
  disabled: boolean;
  setting: ReminderSetting;
  onToggle: (on: boolean) => void;
  onTime: (at: string) => void;
  testID: string;
}

/** 알림 하나: 켜고 끄는 줄과, 켰을 때의 시각 */
export function ReminderRows({ title, sub, timeLabel, on, disabled, setting, onToggle, onTime, testID }: ReminderRowsProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row title={title} sub={sub} right={<Toggle testID={`toggle-${testID}`} label={title} value={on} disabled={disabled} onChange={next => { setOpen(false); onToggle(next); }} />} />
      {on && <Row testID={`btn-${testID}-time`} title={timeLabel} right={formatHour(setting.at)} onPress={() => setOpen(v => !v)} />}
      {on && open && <TimePicker testID={`picker-${testID}`} value={setting.at} onChange={onTime} onClose={() => setOpen(false)} />}
    </>
  );
}
