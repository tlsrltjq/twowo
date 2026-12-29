// 안드로이드에서 서버의 답을 파일로 적어 두지 않게 한다(ADR-049).
// React Native 의 통신 부품은 받은 답을 10MB 까지 cache/http-cache 에 통째로 적는다. Firestore 의 답에는 대화와 사진이 그대로 들어 있어
// 로그아웃해도 휴대폰에 남는다. 물을 때마다 주소가 달라 적어 둔 것을 다시 쓰는 일도 없다.
// 받은 사진은 core/photos/files.ts 가 따로 남기고, 계정이나 연결이 바뀌면 지운다.
const { withMainApplication } = require('expo/config-plugins');

const START = '    loadReactNative(this)\n';
const PROVIDER = 'com.facebook.react.modules.network.OkHttpClientProvider';
const NO_CACHE = `    // 서버의 답을 파일로 적어 두지 않는다 (plugins/withAndroidNoHttpCache.js)
    ${PROVIDER}.setOkHttpClientFactory { ${PROVIDER}.createClientBuilder().build() }
`;

/** 앱의 자바스크립트가 돌기 전에 통신 부품을 만드는 법을 바꾼다. 이미 있으면 그대로 둔다. */
function keepNothing(source) {
  if (source.includes('setOkHttpClientFactory')) return source;
  if (!source.includes(START)) throw new Error('withAndroidNoHttpCache: MainApplication 에서 앱을 시작하는 줄을 찾지 못했습니다.');
  return source.replace(START, NO_CACHE + START);
}

module.exports = function withAndroidNoHttpCache(config) {
  return withMainApplication(config, (cfg) => { cfg.modResults.contents = keepNothing(cfg.modResults.contents); return cfg; });
};

module.exports.keepNothing = keepNothing;
