import '../../test-utils/mocks';

import * as Sentry from '@sentry/react-native';
import { render, screen } from '@testing-library/react-native';
import { hideAsync } from 'expo-splash-screen';

import * as Root from '../../app/_layout';
import * as Tabs from '../../app/(tabs)/_layout';
import { resetApp, restoreApp, tap } from '../../test-utils/app';

jest.mock('../../core/auth/session', () => ({ watchAuthSession: () => () => {} }));

beforeEach(() => resetApp());
afterEach(restoreApp);

it.each([['앱 전체', Root], ['탭', Tabs]])('[BR-TB4] %s: 그리다 멈추면 앱이 꺼지지 않고, 까닭을 남긴 뒤 다시 열 수 있다', async (_name, { ErrorBoundary }) => {
  const retry = jest.fn(async () => {});
  const error = new Error('그리다 멈춤');
  await render(<ErrorBoundary error={error} retry={retry} />); // 테마도 두 사람의 정보도 없는 자리에서 그려진다
  expect(screen.getByText('화면을 열지 못했어요')).toBeTruthy();
  expect(Sentry.captureException).toHaveBeenCalledWith(error);
  expect(hideAsync).toHaveBeenCalled(); // 켜는 중에 멈추면 시작 그림이 덮고 있다
  await tap('btn-reopen');
  expect(retry).toHaveBeenCalledTimes(1);
});
