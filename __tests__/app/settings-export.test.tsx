import '../../test-utils/mocks';

import { screen } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';

import SettingsScreen from '../../app/settings/index';
import { buildCoupleExport } from '../../core/export/coupleExport';
import { ExportError } from '../../core/export/error';
import { shareCoupleExport } from '../../core/export/shareExport';
import { answerAlert, renderApp, resetApp, restoreApp, setClock, setOnline, tap } from '../../test-utils/app';

jest.mock('../../core/auth', () => ({ signOut: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('../../core/export/coupleExport', () => ({ buildCoupleExport: jest.fn() }));
jest.mock('../../core/export/shareExport', () => ({ shareCoupleExport: jest.fn(async () => {}) }));

const collected = (patch: Record<string, unknown> = {}) => (buildCoupleExport as jest.Mock).mockResolvedValue({ missingPhotos: [], externalPhotos: [], ...patch });
let alert: jest.SpyInstance;
const lastAlert = () => alert.mock.calls.at(-1)!.slice(0, 2);

beforeEach(async () => {
  resetApp(); setClock('2026-12-28 21:00');
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(restoreApp);

it('[BR-1] 무엇이 담기는지 묻고 나서 모으고, 저장할 곳을 고르게 한다', async () => {
  collected();
  await renderApp(<SettingsScreen />);
  await tap('btn-export-records');
  expect(buildCoupleExport).not.toHaveBeenCalled();
  expect(lastAlert()[0]).toBe('기록을 파일로 저장할까요?');
  await answerAlert(alert, '파일 만들기');
  expect(buildCoupleExport).toHaveBeenCalledWith('c1', 'u1');
  expect(shareCoupleExport).toHaveBeenCalledTimes(1);
  expect(screen.getByText('기록과 사진을 파일 하나로 저장해요')).toBeTruthy();
});

it('[BR-4] Android 는 폴더를 고르면 말없이 끝나므로 저장했다고 알린다. 그만두면 알리지 않는다', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  collected();
  await renderApp(<SettingsScreen />);
  (shareCoupleExport as jest.Mock).mockResolvedValueOnce(true);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()[0]).toBe('파일로 저장했어요');
  (shareCoupleExport as jest.Mock).mockResolvedValueOnce(false);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()[0]).toBe('기록을 파일로 저장할까요?');
});

it('[BR-2/4] 사진 원본이 빠지면 몇 장인지 알리고, 그만두면 파일을 만들지 않는다', async () => {
  collected({ missingPhotos: ['a'], externalPhotos: ['b', 'c'] });
  await renderApp(<SettingsScreen />);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()).toEqual(['사진 몇 장은 원본이 빠져요', '찾을 수 없는 사진 1장, 예전 저장소나 바깥에 있는 사진 2장이에요. 파일에는 그 목록과 주소를 남겨요.']);
  await answerAlert(alert, '그만두기');
  expect(shareCoupleExport).not.toHaveBeenCalled();
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  await answerAlert(alert, '그대로 만들기');
  expect(shareCoupleExport).toHaveBeenCalledTimes(1);
});

it('[BR-3] 내보내지 못하면 까닭을 알리고 다시 할 수 있다', async () => {
  (buildCoupleExport as jest.Mock).mockRejectedValue(new ExportError('기록 용량이 커서 한 파일로 만들 수 없어요'));
  await renderApp(<SettingsScreen />);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()).toEqual(['내보내지 못했어요', '기록 용량이 커서 한 파일로 만들 수 없어요']);
  (buildCoupleExport as jest.Mock).mockRejectedValue(new Error('network'));
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()).toEqual(['내보내지 못했어요', '인터넷 연결과 저장 공간을 확인하고 다시 해 주세요']);
  expect(shareCoupleExport).not.toHaveBeenCalled();
});

it('인터넷이 끊기면 누를 수 없다', async () => {
  await renderApp(<SettingsScreen />);
  await setOnline(false);
  await tap('btn-export-records');
  expect(alert).not.toHaveBeenCalled();
});
