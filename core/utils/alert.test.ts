import { Alert, Platform } from 'react-native';

import { showAlert } from './alert';

let alert: jest.SpyInstance;
beforeEach(() => { alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(() => jest.restoreAllMocks());

describe('iOS', () => {
  it('받은 그대로 시스템에 넘긴다', () => {
    const buttons = [{ text: '그만두기', style: 'cancel' as const }, { text: '지우기', style: 'destructive' as const }];
    showAlert('이 일정을 지울까요?', undefined, buttons);
    expect(alert.mock.calls.at(-1)).toEqual(['이 일정을 지울까요?', undefined, buttons]);
    showAlert('비밀번호를 바꿨어요');
    expect(alert.mock.calls.at(-1)).toEqual(['비밀번호를 바꿨어요']);
  });
});

describe('Android', () => {
  beforeEach(() => { jest.replaceProperty(Platform, 'OS', 'android'); });

  it('[regression] 뒤로 가기로 닫으면 그만두기를 누른 것과 같다', () => {
    const [stop, go] = [jest.fn(), jest.fn()];
    showAlert('기록을 파일로 저장할까요?', '설명', [{ text: '그만두기', style: 'cancel', onPress: stop }, { text: '파일 만들기', onPress: go }]);
    const { cancelable, onDismiss } = alert.mock.calls.at(-1)![3];
    expect(cancelable).toBe(true);
    onDismiss();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(go).not.toHaveBeenCalled();
  });

  it('[regression] 알리기만 하는 창의 단추는 영어로 나오지 않는다', () => {
    showAlert('비밀번호를 바꿨어요');
    expect(alert.mock.calls.at(-1)![2]).toEqual([{ text: '확인' }]);
    expect(() => alert.mock.calls.at(-1)![3].onDismiss()).not.toThrow();
  });
});
