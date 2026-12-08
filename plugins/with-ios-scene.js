// iOS 27 refuses to launch apps built with its SDK unless they use the scene life cycle
// ("UIScene life cycle is required for apps built with this SDK"). Expo SDK 57 ships the scene
// delegate (ExpoAppSceneDelegate) but its app template still starts React Native from the app
// delegate. This plugin switches the generated iOS project over:
// 1. Info.plist names Expo's scene delegate for the app's window scene.
// 2. AppDelegate keeps creating the React Native factory but no longer opens its own window;
//    the scene delegate makes the window and starts React Native in it.
// Works on iOS 13 and later, so older phones are unaffected.
const { withAppDelegate, withInfoPlist } = require('expo/config-plugins');

const SCENE_DELEGATE = 'EXExpoAppSceneDelegate';

function withSceneManifest(config) {
  return withInfoPlist(config, (c) => {
    c.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [{ UISceneConfigurationName: 'Default Configuration', UISceneDelegateClassName: SCENE_DELEGATE }],
      },
    };
    return c;
  });
}

function withSceneAppDelegate(config) {
  return withAppDelegate(config, (c) => {
    if (c.modResults.language !== 'swift') throw new Error('with-ios-scene: expected a Swift AppDelegate');
    let src = c.modResults.contents;
    if (!src.includes('ExpoReactNativeFactoryProvider')) {
      const cls = /class AppDelegate: ExpoAppDelegate \{/;
      if (!cls.test(src)) throw new Error('with-ios-scene: AppDelegate class line not found');
      src = src.replace(cls, 'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {');
    }
    const start = /\n#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\([\s\S]*?\)\n#endif\n/;
    if (start.test(src)) {
      src = src.replace(start, '\n    // The scene delegate (Info.plist UIApplicationSceneManifest) creates the window and starts React Native.\n');
    } else if (!src.includes('The scene delegate (Info.plist')) {
      throw new Error('with-ios-scene: startReactNative block not found in AppDelegate');
    }
    c.modResults.contents = src;
    return c;
  });
}

module.exports = function withIosScene(config) {
  return withSceneAppDelegate(withSceneManifest(config));
};
