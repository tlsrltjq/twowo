const mockSetInfo = jest.fn(async (_info: string) => {});
const mockModule = jest.fn((_name: string): object | null => ({ setRegistrationInfoAsync: mockSetInfo }));
jest.mock('expo', () => ({ requireOptionalNativeModule: (name: string) => mockModule(name) }));

const load = () => jest.isolateModules(() => { require('..'); });

describe('[regression] 예전 앱이 남긴 푸시 토큰 등록', () => {
  beforeEach(() => jest.clearAllMocks());

  // 2026-12-29 전의 앱이 켜 둔 표시가 키체인에 남아, 새 앱을 켜도 알림 부품이 토큰을 만들어 Expo 서버로 보내던 문제.
  it('앱을 켜면 표시를 비워, 알림 부품이 토큰을 보내지 않게 한다', () => {
    load();
    expect(mockModule).toHaveBeenCalledWith('NotificationsServerRegistrationModule');
    expect(mockSetInfo).toHaveBeenCalledTimes(1);
    // 부품은 이 글을 풀어 isEnabled 를 본다. iOS 는 null 을 받지 않는다.
    expect(JSON.parse(mockSetInfo.mock.calls[0]![0]).isEnabled).toBeUndefined();
  });

  it('비우지 못하거나 그 부품이 없어도 앱은 켜진다', async () => {
    mockSetInfo.mockRejectedValueOnce(new Error('키체인을 열지 못함'));
    expect(load).not.toThrow();
    await Promise.resolve();
    mockModule.mockReturnValueOnce(null);
    expect(load).not.toThrow();
  });
});
