// Expo config plugin: make @react-native-firebase build on iOS (RN 0.81 / New Architecture).
//
// Required combo, learned the hard way:
//   1. use_frameworks! :linkage => :static  (set via expo-build-properties in app.json) — makes the
//      Firebase umbrella + every product's generated `<Pod>-Swift.h` header resolve. Without it you
//      get "FirebaseAuth/FirebaseAuth-Swift.h file not found".
//   2. $RNFirebaseAsStaticFramework = true  — build RNFB's own pods as static frameworks.
//   3. RCT_USE_PREBUILT_RNCORE = 0  — build React Native FROM SOURCE instead of the 0.81 prebuilt
//      binary. The prebuilt React isn't a clang module, so under use_frameworks! RNFBFirestore can't
//      import <React/RCTBridgeModule.h> ("RCTBridgeModule must be imported from module … before it
//      is required"). Source React is a proper framework module, so the import resolves.
//
// We inject (2) and (3) at the very top of the Podfile so they're set before react_native_pods /
// setup_rncore run. (1) comes from app.json's expo-build-properties useFrameworks: "static".
const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Source-React (item 3) is handled by expo-build-properties `ios.buildReactNativeFromSource`.
// This plugin only injects the RNFirebase static-framework flag (item 2).
module.exports = function withRNFirebaseIosBuildFix(config) {
  return withDangerousMod(config, [
    'ios',
    (cfg) => {
      const podfile = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      let contents = fs.readFileSync(podfile, 'utf8');
      // strip any per-pod modular-headers / use_modular_headers lines from earlier attempts
      contents = contents
        .replace(/^\s*use_modular_headers!\n/gm, '')
        .replace(/^\s*pod '[^']+', :modular_headers => true\n/gm, '');
      if (!contents.includes('$RNFirebaseAsStaticFramework')) {
        contents = `$RNFirebaseAsStaticFramework = true\n${contents}`;
      }

      // Building React Native from source pulls the `fmt` library, whose consteval format-string
      // path miscompiles under Xcode 26's clang ("call to consteval function … is not a constant
      // expression"). fmt/base.h hard-codes FMT_USE_CONSTEVAL=1 for clang>=11.1 with NO #ifndef
      // guard, so a -D define can't override it. Patch the header in post_install to make
      // FMT_CONSTEVAL expand to nothing (constexpr instead of consteval) — harmless at runtime.
      const marker = 'PLING_FMT_PATCH';
      if (!contents.includes(marker)) {
        const inject = [
          'post_install do |installer|',
          `    # ${marker}: neuter fmt's consteval (Xcode 26 clang miscompiles it)`,
          "    fmt_base = File.join(__dir__, 'Pods/fmt/include/fmt/base.h')",
          '    if File.exist?(fmt_base)',
          '      txt = File.read(fmt_base)',
          "      patched = txt.gsub('#  define FMT_CONSTEVAL consteval', '#  define FMT_CONSTEVAL')",
          '      File.write(fmt_base, patched) if patched != txt',
          '    end',
        ].join('\n');
        contents = contents.replace('post_install do |installer|', inject);
      }

      fs.writeFileSync(podfile, contents);
      return cfg;
    },
  ]);
};
