import '../../test-utils/mocks';

import { render, screen } from '@testing-library/react-native';

import { Row } from '../Row';

const TEXTS = ['사귄 날', '일정마다 고른 때에 이 휴대폰에서 알려요', '2025년 11월 12일'] as const;
const row = <Row title={TEXTS[0]} sub={TEXTS[1]} right={TEXTS[2]} />;
const lines = () => TEXTS.map(text => screen.getByText(text).props.numberOfLines);
const textSize = (fontScale: number) => jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });

describe('Row', () => {
  afterEach(() => jest.restoreAllMocks());

  it('보통 크기의 글자는 제목, 설명, 값이 한 줄씩이다', async () => {
    textSize(1);
    await render(row);
    expect(lines()).toEqual([1, 1, 1]);
  });

  it('[regression] 휴대폰의 글자를 키우면 말을 자르지 않고 줄을 늘린다', async () => {
    textSize(2);
    await render(row);
    expect(lines()).toEqual([2, 2, 2]);
  });
});
