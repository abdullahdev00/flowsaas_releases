import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.techdine.flowsaas',
  appName: 'Tech Dine',
  webDir: 'dist',
  server: {
    url: 'http://192.168.100.107:5173',
    cleartext: true
  }
};

export default config;
