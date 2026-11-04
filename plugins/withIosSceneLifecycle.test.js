/* global describe, test, expect */
const { transformAppDelegate } = require('./withIosSceneLifecycle');

describe('iOS scene lifecycle', () => {
  const original = `class AppDelegate: ExpoAppDelegate {\n  var window: UIWindow?\n  func launch() {\n    window = UIWindow(frame: UIScreen.main.bounds)\n    factory.startReactNative(\n      withModuleName: "main",\n      in: window,\n      launchOptions: launchOptions)\n  }\n}\n`;

  test('moves React Native startup into a scene and is idempotent', () => {
    const updated = transformAppDelegate(original);
    expect(updated).toContain('savedLaunchOptions = launchOptions');
    expect(updated).toContain('UIWindow(windowScene: windowScene)');
    expect(updated).not.toContain('UIWindow(frame: UIScreen.main.bounds)');
    expect(transformAppDelegate(updated)).toBe(updated);
  });

  test('rejects an unrecognized native template', () => {
    expect(() => transformAppDelegate('class AppDelegate {}')).toThrow();
  });
});
