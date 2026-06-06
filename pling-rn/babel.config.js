module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Reanimated 4 moved its plugin into react-native-worklets. MUST be last.
    plugins: ['react-native-worklets/plugin'],
  };
};
