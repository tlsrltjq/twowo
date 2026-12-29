// Android 에서 앱이 아니라 시스템이 그리는 것의 색을 앱에 맞춘다.
// 1. 달력, 시계, 확인 창과 글 칸의 커서: 색을 주지 않으면 청록색이 섞인다. app.json 에서 앱의 글자색(design-system/themes.ts 의 text.primary)을 준다.
// 2. 화면 맨 아래 시스템 단추(뒤로·홈·최근) 자리: React Native 는 창을 만들 때 한 번만 정한다. 앱만 어둡게 하면 흰 띠가 남아, 밝기가 바뀔 때마다 다시 정한다.
// 3. 그 단추 뒤에 까는 반투명한 띠: 켜는 그림 라이브러리(core-splashscreen)가 Android 10 과 11 에서 꺼 두고, 그 값이 앱까지 남아 글이 단추와 겹친다. 다시 켠다.
const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles, withMainActivity } = require('expo/config-plugins');

const NAME = 'colorAccent';

const setColor = (value) => (cfg) => {
  cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, { name: NAME, value });
  return cfg;
};

const FOLLOW_APP = `
  /** 앱에서 밝게·어둡게를 바꾸면 아래 시스템 단추 자리도 따라간다 (plugins/withAndroidSystemColors.js) */
  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
    super.onConfigurationChanged(newConfig)
    val night = resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK
    androidx.core.view.WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightNavigationBars =
        night != android.content.res.Configuration.UI_MODE_NIGHT_YES
  }
}
`;

/** MainActivity 의 맨 끝(클래스를 닫는 괄호)에 넣는다. 이미 있으면 그대로 둔다. */
function followApp(source) {
  if (source.includes('isAppearanceLightNavigationBars')) return source;
  if (source.includes('onConfigurationChanged')) throw new Error('MainActivity 에 onConfigurationChanged 가 이미 있어요. plugins/withAndroidSystemColors.js 를 고쳐 주세요');
  return source.replace(/\}\s*$/, () => FOLLOW_APP);
}

const setAppStyle = (styles, item) => AndroidConfig.Styles.assignStylesValue(styles, { add: true, parent: AndroidConfig.Styles.getAppThemeGroup(), ...item });

function styleApp(styles) {
  styles = setAppStyle(styles, { name: NAME, value: `@color/${NAME}` });
  return setAppStyle(styles, { name: 'android:enforceNavigationBarContrast', value: 'true', targetApi: '29' });
}

module.exports = function withAndroidSystemColors(config, { light, dark }) {
  config = withMainActivity(config, (cfg) => { cfg.modResults.contents = followApp(cfg.modResults.contents); return cfg; });
  config = withAndroidColors(config, setColor(light));
  config = withAndroidColorsNight(config, setColor(dark));
  return withAndroidStyles(config, (cfg) => { cfg.modResults = styleApp(cfg.modResults); return cfg; });
};

module.exports.followApp = followApp;
module.exports.styleApp = styleApp;
