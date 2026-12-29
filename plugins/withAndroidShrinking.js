// 안드로이드 출시용 빌드에서 쓰지 않는 자바·코틀린 코드와 그림을 빼고 남은 코드를 다듬는다(R8). 앱이 작아지고 빨리 켜진다.
// Play 스토어는 2027년 2월 15일부터 이런 코드가 10MB를 넘는 앱에 빼기·이름 줄이기·다듬기를 모두 요구한다(docs/android.md).
// 자바스크립트를 줄이는 것과는 다르다. 그쪽은 켜면 로그인이 되지 않는다(ADR-045).
const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

const SETTINGS = {
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
  // 줄이는 일은 메모리를 많이 쓴다. 틀의 2GB로는 거의 멈춘 채 끝나지 않는다.
  'org.gradle.jvmargs': '-Xmx4096m -XX:MaxMetaspaceSize=1024m',
};

/** gradle.properties 에 적는다. 이미 있으면 값을 바꾼다. */
function shrinkRelease(properties) {
  const others = properties.filter(({ type, key }) => type !== 'property' || !(key in SETTINGS));
  return [...others, ...Object.entries(SETTINGS).map(([key, value]) => ({ type: 'property', key, value }))];
}

const PLAIN_RULES = 'getDefaultProguardFile("proguard-android.txt")';
const FULL_RULES = 'getDefaultProguardFile("proguard-android-optimize.txt")';

/** Expo 의 틀은 다듬기를 끈 기본 규칙을 쓴다. 켠 규칙으로 바꾼다. */
function optimizeRelease(gradle) {
  if (gradle.includes(FULL_RULES)) return gradle;
  if (!gradle.includes(PLAIN_RULES)) throw new Error('withAndroidShrinking: build.gradle 에서 줄이기 규칙을 찾지 못했습니다.');
  return gradle.replace(PLAIN_RULES, FULL_RULES);
}

module.exports = function withAndroidShrinking(config) {
  config = withAppBuildGradle(config, (cfg) => { cfg.modResults.contents = optimizeRelease(cfg.modResults.contents); return cfg; });
  return withGradleProperties(config, (cfg) => { cfg.modResults = shrinkRelease(cfg.modResults); return cfg; });
};

module.exports.shrinkRelease = shrinkRelease;
module.exports.optimizeRelease = optimizeRelease;
