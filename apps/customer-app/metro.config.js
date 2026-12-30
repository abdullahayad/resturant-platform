// Expo's default bundler settings, plus one web-only swap: the browser test
// version uses src/lib/secureStore.web.ts in place of expo-secure-store
// (which has no web version). Phone builds are unchanged.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const webSecureStore = path.resolve(__dirname, 'src/lib/secureStore.web.ts');
const defaultResolve = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'expo-secure-store') {
    return { type: 'sourceFile', filePath: webSecureStore };
  }
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
