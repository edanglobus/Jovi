// Private storage on this device for other features (the New job draft holds phone and
// address). Phones: the keychain or keystore through chunked secure-store, never AsyncStorage.
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { createChunkedStorage } from "./chunked-storage";

export interface DeviceStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

// The owner web build has no keychain: the tab's sessionStorage, gone when the tab closes, so
// personal data never stays in the browser (revisit before the web build ships, B11 shape).
const webStorage: DeviceStorage = {
  getItem: async (key) => globalThis.sessionStorage?.getItem(key) ?? null,
  setItem: async (key, value) => globalThis.sessionStorage?.setItem(key, value),
  removeItem: async (key) => globalThis.sessionStorage?.removeItem(key),
};

export const deviceStorage: DeviceStorage =
  Platform.OS === "web" ? webStorage : createChunkedStorage(SecureStore);
