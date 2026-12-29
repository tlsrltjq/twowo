/* global describe, test, expect */
const { readFileSync } = require('node:fs');
const { gunzipSync } = require('node:zlib');

const { optimizeRelease, shrinkRelease } = require('./withAndroidShrinking');

const MINIFY = 'android.enableMinifyInReleaseBuilds';
const SHRINK = 'android.enableShrinkResourcesInReleaseBuilds';
/** prebuild 가 android/ 를 만들 때 쓰는 Expo 의 틀 */
const template = gunzipSync(readFileSync(require.resolve('expo/template.tgz'))).toString('latin1');

describe('Android release shrinking', () => {
  test('줄이기를 켜고 다른 설정은 그대로 둔다. 두 번 돌려도 한 번만 적는다', () => {
    const before = [{ type: 'comment', value: '설명' }, { type: 'property', key: 'hermesEnabled', value: 'true' }, { type: 'property', key: MINIFY, value: 'false' }];
    const after = shrinkRelease(before);
    const values = key => after.filter(p => p.key === key).map(p => p.value);
    expect(after).toEqual(expect.arrayContaining(before.slice(0, 2)));
    expect([values(MINIFY), values(SHRINK)]).toEqual([['true'], ['true']]);
    expect(shrinkRelease(after)).toHaveLength(after.length);
  });

  test('Expo의 틀이 두 설정을 읽는다. 이름이 바뀌면 줄이기가 말없이 꺼진다', () => {
    for (const key of [MINIFY, SHRINK]) expect(template).toContain(`findProperty('${key}')`);
  });

  test('다듬기까지 하는 규칙으로 바꾼다. 틀이 달라졌으면 멈춘다', () => {
    const rules = /proguardFiles getDefaultProguardFile\("[\w.-]+"\), "proguard-rules\.pro"/.exec(template)[0];
    const updated = optimizeRelease(rules);
    expect(updated).toContain('proguard-android-optimize.txt');
    expect(optimizeRelease(updated)).toBe(updated);
    expect(() => optimizeRelease('proguardFiles "rules.pro"')).toThrow('찾지 못했습니다');
  });
});
