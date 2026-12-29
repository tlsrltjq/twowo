import '../../test-utils/mocks';

import { act, screen } from '@testing-library/react-native';

import { PhotoSourceSheet } from '../../components/PhotoSourceSheet';
import { askPhotoSource } from '../../core/photos/source';
import { renderApp, resetApp, restoreApp, tap, tapOutside } from '../../test-utils/app';

beforeEach(() => resetApp());
afterEach(restoreApp);

it('Android 의 사진 시트: 묻기 전에는 없고, 고른 것을 돌려준다', async () => {
  await renderApp(<PhotoSourceSheet />);
  expect(screen.queryByTestId('photo-source-album')).toBeNull();
  let asked = Promise.resolve<string | null>('');
  await act(async () => { asked = askPhotoSource(['album', 'camera', 'remove']); });
  for (const label of ['앨범에서 고르기', '사진 찍기', '사진 빼기']) expect(screen.getByText(label)).toBeTruthy();
  await tap('photo-source-camera');
  await expect(asked).resolves.toBe('camera');
});

it('바깥을 누르거나 뒤로 가면 그만둔 것이다', async () => {
  await renderApp(<PhotoSourceSheet />);
  let asked = Promise.resolve<string | null>('');
  await act(async () => { asked = askPhotoSource(['album', 'camera']); });
  await tapOutside('sheet-photo-source');
  await expect(asked).resolves.toBeNull();
});
