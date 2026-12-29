// 출시용 서명 정보는 저장소에도 android/(prebuild 가 다시 만든다)에도 두지 않는다.
// 아래 네 값을 ~/.gradle/gradle.properties 에 적거나 -P 로 주면 그 키로 서명한다(docs/android.md).
// 없으면 시험용(debug) 키로 서명한다. 휴대폰에 깔아 볼 수는 있지만 Play 스토어는 받지 않는다.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// @generated twowo-release-signing';

const SIGNING_CONFIG = `
        ${MARKER}
        if (findProperty('TWOWO_UPLOAD_STORE_FILE')) {
            release {
                storeFile file(findProperty('TWOWO_UPLOAD_STORE_FILE'))
                storePassword findProperty('TWOWO_UPLOAD_STORE_PASSWORD')
                keyAlias findProperty('TWOWO_UPLOAD_KEY_ALIAS')
                keyPassword findProperty('TWOWO_UPLOAD_KEY_PASSWORD')
            }
        } else {
            logger.warn('[twowo] TWOWO_UPLOAD_* 가 없어 release 를 시험용 키로 서명합니다. Play 스토어에는 올릴 수 없습니다.')
        }`;

function addReleaseSigning(gradle) {
  if (gradle.includes(MARKER)) return gradle;
  const debugConfig = /(signingConfigs \{\s*debug \{[^}]*\})/;
  const releaseUsesDebug = /(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/;
  if (!debugConfig.test(gradle) || !releaseUsesDebug.test(gradle)) {
    throw new Error('withAndroidReleaseSigning: build.gradle 에서 서명 설정을 찾지 못했습니다.');
  }
  return gradle
    .replace(debugConfig, `$1${SIGNING_CONFIG}`)
    .replace(releaseUsesDebug, `$1signingConfig signingConfigs.findByName('release') ?: signingConfigs.debug`);
}

module.exports = function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = addReleaseSigning(cfg.modResults.contents);
    return cfg;
  });
};

module.exports.addReleaseSigning = addReleaseSigning;
