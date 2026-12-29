const mockCalls: string[] = [];
const mockSetInfo = jest.fn(async (info: string) => { mockCalls.push(`등록을 ${info} 로`); });
const mockModule = jest.fn((_name: string): object | null => ({ setRegistrationInfoAsync: mockSetInfo }));
jest.mock('expo', () => ({ requireOptionalNativeModule: (name: string) => mockModule(name) }));
// 진짜 부품은 불리는 순간 남은 등록을 읽고, 켜져 있으면 토큰을 만들어 보낸다.
jest.mock('expo-notifications', () => { mockCalls.push('부품을 부름'); return { setNotificationHandler: () => {} }; });

const load = (path: string) => jest.isolateModules(() => { require(path); });

describe('[regression] 예전 앱이 남긴 푸시 토큰 등록', () => {
  beforeEach(() => { jest.clearAllMocks(); mockCalls.length = 0; });

  // 2026-12-29 전의 앱이 켜 둔 등록이 키체인에 남아, 새 앱을 켜도 알림 부품이 토큰을 만들어 Expo 서버로 보내던 문제.
  // 부품보다 늦게 비우면 새 앱을 처음 켤 때 한 번은 나간다. iOS 는 null 을 받지 않으므로 빈 값을 넣는다.
  it.each(['../expo', '../index', '../useAllowed'])('%s 를 부르면 등록을 비운 다음에 알림 부품을 부른다', path => {
    load(path);
    expect(mockModule).toHaveBeenCalledWith('NotificationsServerRegistrationModule');
    expect(mockCalls).toEqual(['등록을 {} 로', '부품을 부름']);
  });

  it('비우지 못하거나 그 부품이 없어도 앱은 켜진다', async () => {
    mockSetInfo.mockRejectedValueOnce(new Error('키체인을 열지 못함'));
    expect(() => load('../index')).not.toThrow();
    await Promise.resolve();
    mockModule.mockReturnValueOnce(null);
    expect(() => load('../index')).not.toThrow();
  });
});
