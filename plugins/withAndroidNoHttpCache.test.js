/* global describe, test, expect */
const { expo } = require('../app.json');
const { keepNothing } = require('./withAndroidNoHttpCache');

const APPLICATION = `class MainApplication : Application(), ReactApplication {
  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
  }
}
`;

describe('Android http cache', () => {
  test('[BR-S2] 대화와 사진이 든 서버의 답을 파일로 적지 않는다. 앱을 시작하기 전에 정하고, 두 번 돌려도 한 번만 넣는다', () => {
    expect(expo.plugins).toContain('./plugins/withAndroidNoHttpCache');
    const updated = keepNothing(APPLICATION);
    expect(updated.match(/setOkHttpClientFactory/g)).toHaveLength(1);
    expect(updated.indexOf('setOkHttpClientFactory')).toBeLessThan(updated.indexOf('loadReactNative(this)'));
    expect(updated).toContain('createClientBuilder().build()'); // 폴더를 받는 쪽(createClientBuilder(context))은 파일로 적는다
    expect(keepNothing(updated)).toBe(updated);
  });

  test('틀이 달라져 넣을 자리가 없으면 조용히 지나가지 않고 멈춘다', () => {
    expect(() => keepNothing(APPLICATION.replace('loadReactNative(this)', 'startReactNative()'))).toThrow();
  });
});
