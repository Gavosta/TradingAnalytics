import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tradinganalytics.wealthhub',
  appName: 'TradingAnalytics',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#030712',
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#030712',
  },
};

export default config;
