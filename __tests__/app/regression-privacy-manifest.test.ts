/**
 * [regression] 앱의 개인정보 파일에 부품이 쓰는 기능의 까닭이 빠져 있던 문제.
 * 미리 만들어 둔 Expo 부품은 자기 개인정보 파일을 앱에 넣지 않아서, 까닭을 앱의 파일(app.json)에도 적어야 한다.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

interface Entry { NSPrivacyAccessedAPIType: string; NSPrivacyAccessedAPITypeReasons: string[] }

const MODULES = join(__dirname, '../../node_modules');
/** 다른 앱에 넣어 쓰는 부품만 적을 수 있는 까닭. 앱의 파일에는 적지 않는다 */
const ONLY_FOR_PACKAGES = '0A2A.1';
const app = JSON.parse(readFileSync(join(__dirname, '../../app.json'), 'utf8')) as { expo: { ios: { privacyManifests?: { NSPrivacyAccessedAPITypes: Entry[] } } } };
const listed = (app.expo.ios.privacyManifests?.NSPrivacyAccessedAPITypes ?? []).flatMap(entry => entry.NSPrivacyAccessedAPITypeReasons.map(reason => `${entry.NSPrivacyAccessedAPIType} ${reason}`));

/** 부품이 자기 개인정보 파일에 밝힌 것: `기능 까닭` */
function declaredBy(file: string): string[] {
  let api = '';
  return [...readFileSync(file, 'utf8').matchAll(/<string>([^<]+)<\/string>/g)].flatMap(([, value = '']) => {
    if (value.startsWith('NSPrivacyAccessedAPICategory')) { api = value; return []; }
    return api && value !== ONLY_FOR_PACKAGES ? [`${api} ${value}`] : [];
  });
}

describe('[regression] 앱의 개인정보 파일', () => {
  it('쓰는 부품이 밝힌 까닭을 모두 적는다', () => {
    const packages = readdirSync(MODULES).flatMap(name => (name.startsWith('@') ? readdirSync(join(MODULES, name)).map(child => join(name, child)) : [name]));
    const files = packages.map(name => join(MODULES, name, 'ios/PrivacyInfo.xcprivacy')).filter(existsSync);
    expect(files.length).toBeGreaterThan(3);
    expect([...new Set(files.flatMap(declaredBy))].filter(reason => !listed.includes(reason))).toEqual([]);
  });

  it('부품만 적을 수 있는 까닭은 적지 않는다', () => {
    expect(listed.filter(reason => reason.endsWith(ONLY_FOR_PACKAGES))).toEqual([]);
  });
});
