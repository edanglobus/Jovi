// Private storage on this device for other features (the New job draft holds phone and
// address): the keychain or keystore through chunked secure-store, never AsyncStorage.
import * as SecureStore from "expo-secure-store";
import { createChunkedStorage } from "./chunked-storage";

export interface DeviceStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const deviceStorage: DeviceStorage = createChunkedStorage(SecureStore);
