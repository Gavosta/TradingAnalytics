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
    backgroundColor: '#0d1117',
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#0d1117',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_bell',
      iconColor: '#ef4444',
    },
  },
};

export default config;
