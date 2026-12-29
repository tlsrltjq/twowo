/* global describe, test, expect */
const { expo } = require('../app.json');
const { buildColors, DEFAULT_THEME } = require('../design-system/themes');
const { followApp, styleApp } = require('./withAndroidSystemColors');

const ACTIVITY = `class MainActivity : ReactActivity() {
  override fun getMainComponentName(): String = "main"
}
`;

describe('Android system colors', () => {
  test('시스템 창과 커서의 색이 앱의 글자색과 같다', () => {
    const [, colors] = expo.plugins.find(plugin => Array.isArray(plugin) && plugin[0].endsWith('withAndroidSystemColors'));
    const ink = (isDark) => buildColors({ ...DEFAULT_THEME, isDark }).text.primary;
    expect(colors).toEqual({ light: ink(false), dark: ink(true) });
  });

  test('밝기가 바뀌면 아래 시스템 단추 자리를 다시 정한다. 두 번 돌려도 한 번만 넣는다', () => {
    const updated = followApp(ACTIVITY);
    expect(updated).toContain('getMainComponentName');
    expect(updated.trimEnd().endsWith('  }\n}')).toBe(true);
    expect(updated.match(/override fun onConfigurationChanged/g)).toHaveLength(1);
    expect(followApp(updated)).toBe(updated);
  });

  test('[regression] 시스템 단추 뒤의 띠를 켠다. 켜지 않으면 Android 10 과 11 에서 글이 단추와 겹친다. 두 번 돌려도 한 번만 넣는다', () => {
    const styles = styleApp(styleApp({ resources: { style: [{ $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [] }] } }));
    expect(styles.resources.style[0].item).toEqual([
      { _: '@color/colorAccent', $: { name: 'colorAccent' } },
      { _: 'true', $: { name: 'android:enforceNavigationBarContrast', 'tools:targetApi': '29' } },
    ]);
  });

  test('틀이 달라져 같은 함수가 이미 있으면 조용히 겹치지 않고 멈춘다', () => {
    expect(() => followApp(ACTIVITY.replace('}', '  override fun onConfigurationChanged() {}\n}'))).toThrow();
  });
});
