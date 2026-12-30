import '../../test-utils/mocks';

import { act, fireEvent, screen } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';

import DeleteAccountScreen from '../../app/settings/delete-account';
import DisconnectScreen from '../../app/settings/disconnect';
import SettingsScreen from '../../app/settings/index';
import { deleteAccount } from '../../core/auth';
import { writeCoupleExport } from '../../core/export/coupleExport';
import { ExportError } from '../../core/export/error';
import { openExportFile } from '../../core/export/exportFile';
import { answerAlert, renderApp, resetApp, restoreApp, setClock, setOnline, stored, tap } from '../../test-utils/app';

jest.mock('../../core/auth', () => ({ signOut: jest.fn(), deleteAccount: jest.fn(async () => {}), AccountDeletionPendingError: class extends Error {} }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('../../core/export/coupleExport', () => ({ writeCoupleExport: jest.fn() }));
jest.mock('../../core/export/exportFile', () => ({ openExportFile: jest.fn() }));

const file = { write: jest.fn(), save: jest.fn(), discard: jest.fn() };
const collected = (patch: Record<string, unknown> = {}) => (writeCoupleExport as jest.Mock).mockResolvedValue({ missingPhotos: [], externalPhotos: [], ...patch });
let alert: jest.SpyInstance;
const lastAlert = () => alert.mock.calls.at(-1)!.slice(0, 2);

beforeEach(async () => {
  resetApp(); setClock('2026-12-28 21:00');
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  (openExportFile as jest.Mock).mockReturnValue(file);
  file.save.mockReset().mockResolvedValue(true);
});
afterEach(restoreApp);

it('[BR-1/4] 무엇이 담기는지 묻고 나서 모으고, 저장할 곳을 고르게 한 뒤 만들던 파일을 지운다', async () => {
  collected();
  await renderApp(<SettingsScreen />);
  await tap('btn-export-records');
  expect(openExportFile).not.toHaveBeenCalled();
  expect(lastAlert()[0]).toBe('기록을 파일로 저장할까요?');
  await answerAlert(alert, '파일 만들기');
  expect(writeCoupleExport).toHaveBeenCalledWith('c1', 'u1', file.write);
  expect(file.save).toHaveBeenCalledTimes(1);
  expect(file.discard).toHaveBeenCalledTimes(1);
  expect(file.discard.mock.invocationCallOrder[0]).toBeGreaterThan(file.save.mock.invocationCallOrder[0]!);
  expect(screen.getByText('기록과 사진을 파일 하나로 저장해요')).toBeTruthy();
});

it('[BR-4] Android 는 폴더를 고르면 말없이 끝나므로 저장했다고 알린다. 그만두면 알리지 않는다', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  collected();
  await renderApp(<SettingsScreen />);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()[0]).toBe('파일로 저장했어요');
  file.save.mockResolvedValueOnce(false);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()[0]).toBe('기록을 파일로 저장할까요?');
  expect(file.discard).toHaveBeenCalledTimes(2);
});

it('[BR-2/4] 사진 원본이 빠지면 몇 장인지 알리고, 그만두면 저장하지 않는다', async () => {
  collected({ missingPhotos: ['a'], externalPhotos: ['b', 'c'] });
  await renderApp(<SettingsScreen />);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()).toEqual(['사진 몇 장은 원본이 빠져요', '찾을 수 없는 사진 1장, 예전 저장소나 바깥에 있는 사진 2장이에요. 파일에는 그 목록과 주소를 남겨요.']);
  await answerAlert(alert, '그만두기');
  expect(file.save).not.toHaveBeenCalled();
  expect(file.discard).toHaveBeenCalledTimes(1);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  await answerAlert(alert, '그대로 만들기');
  expect(file.save).toHaveBeenCalledTimes(1);
});

it('[BR-3/4] 내보내지 못하면 까닭을 알리고, 만들던 파일을 지우고, 다시 할 수 있다', async () => {
  (writeCoupleExport as jest.Mock).mockRejectedValue(new ExportError('기록이 많아 한 번에 내보내지 못해요'));
  await renderApp(<SettingsScreen />);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()).toEqual(['내보내지 못했어요', '기록이 많아 한 번에 내보내지 못해요']);
  (writeCoupleExport as jest.Mock).mockRejectedValue(new Error('network'));
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()).toEqual(['내보내지 못했어요', '인터넷 연결과 저장 공간을 확인하고 다시 해 주세요']);
  expect(file.save).not.toHaveBeenCalled();
  expect(file.discard).toHaveBeenCalledTimes(2);
  (openExportFile as jest.Mock).mockImplementation(() => { throw new Error('no space'); });
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(lastAlert()[0]).toBe('내보내지 못했어요');
});

it.each(['연결 끊기', '계정 삭제'])('[BR-5] 설정에서 모으기 시작하고 %s로 가도, 다 모을 때까지는 누를 수 없고 두 번 모으지도 않는다', async where => {
  let finish = () => {};
  (writeCoupleExport as jest.Mock).mockReturnValue(new Promise(resolve => { finish = () => resolve({ missingPhotos: [], externalPhotos: [] }); }));
  const app = await renderApp(<SettingsScreen />);
  await tap('btn-export-records');
  await answerAlert(alert, '파일 만들기');
  expect(screen.getByText('기록을 모으고 있어요')).toBeTruthy();
  await app.unmount();

  const disconnecting = where === '연결 끊기';
  const gone = () => (disconnecting ? stored('couples/c1')!.status === 'disconnected' : (deleteAccount as jest.Mock).mock.calls.length > 0);
  await renderApp(disconnecting ? <DisconnectScreen /> : <DeleteAccountScreen />);
  await fireEvent.changeText(screen.getByTestId(disconnecting ? 'input-partner-name' : 'input-delete-password'), disconnecting ? '지우' : 'secret123');
  const confirm = disconnecting ? 'btn-confirm-disconnect' : 'btn-confirm-delete';
  expect(screen.getByText('기록을 모으고 있어요')).toBeTruthy();
  await tap('btn-export-records');
  await tap(confirm);
  expect(gone()).toBe(false);
  expect(writeCoupleExport).toHaveBeenCalledTimes(1);

  await act(async () => { finish(); });
  await tap(confirm);
  expect(gone()).toBe(true);
});

it('인터넷이 끊기면 누를 수 없다', async () => {
  await renderApp(<SettingsScreen />);
  await setOnline(false);
  await tap('btn-export-records');
  expect(alert).not.toHaveBeenCalled();
});
