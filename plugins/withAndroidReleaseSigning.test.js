/* global describe, test, expect */
const { addReleaseSigning } = require('./withAndroidReleaseSigning');

describe('Android release signing', () => {
  const original = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

  test('reads the upload key from Gradle properties, keeps debug builds on the debug key and is idempotent', () => {
    const updated = addReleaseSigning(original);
    expect(updated).toContain("storeFile file(findProperty('TWOWO_UPLOAD_STORE_FILE'))");
    expect(updated).toContain("signingConfig signingConfigs.findByName('release') ?: signingConfigs.debug\n            minifyEnabled");
    expect(updated).toContain('debug {\n            signingConfig signingConfigs.debug\n');
    expect(addReleaseSigning(updated)).toBe(updated);
  });

  test('rejects an unrecognized native template', () => {
    expect(() => addReleaseSigning('android {}')).toThrow();
  });
});
