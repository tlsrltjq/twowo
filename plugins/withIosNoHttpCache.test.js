/* global describe, test, expect */
const { expo } = require('../app.json');
const { keepNothing } = require('./withIosNoHttpCache');

const APP_DELEGATE = `class AppDelegate: ExpoAppDelegate {
  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = ExpoReactNativeFactory(delegate: delegate)
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
`;

describe('iOS http cache', () => {
  test('[BR-S2] 대화와 사진이 든 서버의 답을 파일로 적지 않는다. 앱을 시작하기 전에 정하고, 두 번 돌려도 한 번만 넣는다', () => {
    expect(expo.plugins).toContain('./plugins/withIosNoHttpCache');
    const updated = keepNothing(APP_DELEGATE);
    expect(updated.match(/diskCapacity: 0/g)).toHaveLength(1);
    expect(updated.indexOf('removeAllCachedResponses()')).toBeLessThan(updated.indexOf('diskCapacity: 0')); // 바꾼 뒤에 지우면 예전 것이 남는다
    expect(updated.indexOf('diskCapacity: 0')).toBeLessThan(updated.indexOf('ReactNativeDelegate()'));
    expect(keepNothing(updated)).toBe(updated);
  });

  test('틀이 달라져 넣을 자리가 없으면 조용히 지나가지 않고 멈춘다', () => {
    expect(() => keepNothing(APP_DELEGATE.replace('ReactNativeDelegate()', 'Starter()'))).toThrow();
  });
});
