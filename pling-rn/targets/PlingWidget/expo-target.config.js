/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'PlingWidget',
  // Shared container so the widget reads the same presence the app writes.
  entitlements: {
    'com.apple.security.application-groups': ['group.com.pling.ios'],
  },
  frameworks: ['SwiftUI', 'WidgetKit', 'AppIntents', 'ActivityKit'],
  // Interactive widgets (Button(intent:)) require iOS 17.
  deploymentTarget: '17.0',
});
