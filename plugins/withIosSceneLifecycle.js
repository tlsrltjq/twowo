/* global __dirname */
const fs = require('fs');
const path = require('path');
const { withAppDelegate, withInfoPlist } = require('expo/config-plugins');

// Expo SDK 56's template predates the iOS 27 scene lifecycle requirement.
function transformAppDelegate(contents) {
  if (contents.includes('class SceneDelegate: UIResponder, UIWindowSceneDelegate')) return contents;
  const anchor = '  var window: UIWindow?\n';
  const windowLine = '    window = UIWindow(frame: UIScreen.main.bounds)\n';
  const start = /    factory\.startReactNative\(\n      withModuleName: "main",\n      in: window,\n      launchOptions: launchOptions\)\n/;
  if (!contents.includes(anchor) || !contents.includes(windowLine) || !start.test(contents)) {
    throw new Error('iOS AppDelegate template changed; review the scene lifecycle plugin');
  }
  return contents
    .replace(anchor, `${anchor}  var savedLaunchOptions: [UIApplication.LaunchOptionsKey: Any]?\n`)
    .replace(windowLine, '    savedLaunchOptions = launchOptions\n')
    .replace(start, '') + fs.readFileSync(path.join(__dirname, 'SceneDelegate.swift.txt'), 'utf8');
}

function withIosSceneLifecycle(config) {
  config = withAppDelegate(config, (mod) => {
    mod.modResults.contents = transformAppDelegate(mod.modResults.contents);
    return mod;
  });
  return withInfoPlist(config, (mod) => {
    if (mod.modResults.UIApplicationSceneManifest &&
        mod.modResults.UIApplicationSceneManifest.UISceneConfigurations?.UIWindowSceneSessionRoleApplication?.[0]?.UISceneDelegateClassName !== '$(PRODUCT_MODULE_NAME).SceneDelegate') {
      throw new Error('An existing iOS scene configuration requires manual review');
    }
    mod.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [{
          UISceneConfigurationName: 'Default Configuration',
          UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
        }],
      },
    };
    return mod;
  });
}
module.exports = withIosSceneLifecycle;
module.exports.transformAppDelegate = transformAppDelegate;
