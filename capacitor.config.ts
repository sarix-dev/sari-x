import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sarix.app',
  appName: 'ساري X',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: true,
    allowNavigation: [
      'ais-pre-rff6aq6cleszkycmws2sgq-457090397147.europe-west2.run.app',
      'ais-dev-rff6aq6cleszkycmws2sgq-457090397147.europe-west2.run.app',
      '*.run.app',
      '*',
    ],
  },
  android: {
    backgroundColor: '#09090b',
    allowMixedContent: true,
    captureInput: false,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
