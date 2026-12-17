import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.vibespace.app",
  appName: "VibeSpace",
  webDir: "capacitor-dist",
  backgroundColor: "#050508",
  server: {
    url: "https://vibespace-pi.vercel.app",
    androidScheme: "https",
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#050508",
  },
};

export default config;
