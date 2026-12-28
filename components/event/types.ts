import { EventType } from '../../core/calendar';
import { Colors } from '../../design-system/themes';

/** 화면에 늘어놓는 차례 */
export const EVENT_TYPES: { type: EventType; label: string }[] = [
  { type: 'date', label: '데이트' }, { type: 'general', label: '일정' }, { type: 'exercise', label: '운동' },
];

export const typeLabel = (type: EventType): string => EVENT_TYPES.find(t => t.type === type)!.label;

/** 유형을 나타내는 점의 색. 날짜 칸의 코랄 점과 달리 목록과 상세에서만 쓴다. */
export const typeColor = (type: EventType, colors: Colors): string =>
  ({ date: colors.accent.primary, exercise: colors.accent.warm, general: colors.text.muted })[type];
