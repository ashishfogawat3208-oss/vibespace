import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.vibespace.app",
  appName: "VibeSpace",
  webDir: "capacitor-dist",
  backgroundColor: "#06080f",
  server: {
    url: "https://vibespace-pi.vercel.app",
    androidScheme: "https",
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#06080f",
  },
};

export default config;
