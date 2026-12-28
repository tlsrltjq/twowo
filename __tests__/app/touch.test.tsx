import '../../test-utils/mocks';

import { render, screen } from '@testing-library/react-native';
import { Trash2 } from 'lucide-react-native';
import { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import { Button } from '../../design-system/Button';
import { Chip } from '../../design-system/Chip';
import { HeaderButton } from '../../design-system/HeaderButton';
import { IconButton } from '../../design-system/IconButton';
import { LoadFailed } from '../../design-system/LoadFailed';
import { Row } from '../../design-system/Row';
import { Segment } from '../../design-system/Segment';
import { SheetAction } from '../../design-system/SheetAction';
import { size, typography } from '../../design-system/tokens';
import { MessageRow } from '../../features/chat/MessageRow';
import type { Message } from '../../features/chat/types';

const nothing = () => {};
const said: Message = { id: 'm1', senderId: 'u1', text: '응', createdAt: new Date('2026-12-29T03:00:00Z'), hearts: [] };

/** 그림과 여백에 hitSlop 을 더한, 손가락이 닿는 가장 작은 크기 */
function reach(testID: string): { width?: number; height: number } {
  const { props } = screen.getByTestId(testID);
  const s = StyleSheet.flatten(props.style) as Record<'width' | 'minWidth' | 'height' | 'minHeight' | 'paddingVertical', number | undefined>;
  const slop = typeof props.hitSlop === 'number' ? { top: props.hitSlop, bottom: props.hitSlop, left: props.hitSlop, right: props.hitSlop } : props.hitSlop ?? {};
  const height = s.height ?? s.minHeight ?? typography.body.lineHeight + (s.paddingVertical ?? 0) * 2;
  const width = s.width ?? s.minWidth;
  return { height: height + (slop.top ?? 0) + (slop.bottom ?? 0), ...(width === undefined ? {} : { width: width + (slop.left ?? 0) + (slop.right ?? 0) }) };
}

describe('[regression] 누르는 영역은 44pt 이상이다', () => {
  it.each<[string, string, ReactElement]>([
    ['둘 중 고르기', 'mode-a', <Segment key="s" testID="mode" options={[{ id: 'a', label: '월' }, { id: 'b', label: '주' }]} value="b" onChange={nothing} />],
    ['칩', 'chip', <Chip key="c" testID="chip" label="데이트" onPress={nothing} />],
    ['아이콘 단추', 'icon', <IconButton key="i" testID="icon" icon={Trash2} label="지우기" onPress={nothing} />],
    ['머리말 단추', 'head', <HeaderButton key="h" testID="head" label="저장" onPress={nothing} />],
    ['단추', 'button', <Button key="b" testID="button" label="저장" onPress={nothing} />],
    ['목록 한 줄', 'row', <Row key="r" testID="row" title="프로필" onPress={nothing} />],
    ['시트의 할 일', 'act', <SheetAction key="a" testID="act" icon={Trash2} label="지우기" onPress={nothing} />],
    ['다시 시도', 'load-failed-retry', <LoadFailed key="l" onRetry={nothing} />],
    ['한 글자 말풍선', 'message-m1', <MessageRow key="m" row={{ message: said, mine: true, first: true, last: true, day: null, read: false }} name="지우" offline={false} lit={false} onMenu={nothing} onPhoto={nothing} />],
  ])('%s', async (_name, testID, element) => {
    await render(element);
    const { width, height } = reach(testID);
    expect(height).toBeGreaterThanOrEqual(size.touch);
    if (width !== undefined) expect(width).toBeGreaterThanOrEqual(size.touch);
  });
});
