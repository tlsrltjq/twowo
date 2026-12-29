// iPhone 에서 서버의 답을 파일로 적어 두지 않게 한다(ADR-049). 안드로이드의 withAndroidNoHttpCache 와 같은 일이다.
// iPhone 은 앱이 받은 답을 Library/Caches/{앱 이름} 의 Cache.db 와 fsCachedData 에 스스로 적는다. 대화와 사진이 그대로 들어 있고 로그아웃해도 남는다.
const { withAppDelegate } = require('expo/config-plugins');

const START = '    let delegate = ReactNativeDelegate()\n';
const NO_CACHE = `    // 서버의 답을 파일로 적어 두지 않고, 예전 앱이 적어 둔 것은 지운다 (plugins/withIosNoHttpCache.js)
    URLCache.shared.removeAllCachedResponses()
    URLCache.shared = URLCache(memoryCapacity: 0, diskCapacity: 0)
`;

/** 통신하는 부품은 만들어질 때의 URLCache.shared 를 쓴다. 그래서 앱의 자바스크립트가 돌기 전에 바꾼다. 이미 있으면 그대로 둔다. */
function keepNothing(source) {
  if (source.includes('URLCache.shared')) return source;
  if (!source.includes(START)) throw new Error('withIosNoHttpCache: AppDelegate 에서 앱을 시작하는 줄을 찾지 못했습니다.');
  return source.replace(START, NO_CACHE + START);
}

module.exports = function withIosNoHttpCache(config) {
  return withAppDelegate(config, (cfg) => { cfg.modResults.contents = keepNothing(cfg.modResults.contents); return cfg; });
};

module.exports.keepNothing = keepNothing;
