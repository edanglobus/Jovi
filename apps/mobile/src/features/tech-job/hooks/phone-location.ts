// The expo-location adapter of the PhoneLocation port (B87): "while using" only, one reading at
// a time, never in the background. A phone with no location module answers "unavailable".
import * as Location from "expo-location";
import type { PermissionStatus, PhoneLocation } from "../status-point";

const toStatus = (status: string): PermissionStatus =>
  status === "granted" || status === "denied" ? status : "undetermined";

async function orUnavailable(ask: () => Promise<{ status: string }>): Promise<PermissionStatus> {
  try {
    return toStatus((await ask()).status);
  } catch {
    return "unavailable";
  }
}

export const phoneLocation: PhoneLocation = {
  status: () => orUnavailable(Location.getForegroundPermissionsAsync),
  ask: () => orUnavailable(Location.requestForegroundPermissionsAsync),
  current: async () => {
    const { coords } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      lat: coords.latitude,
      lng: coords.longitude,
      accuracyMeters: coords.accuracy ?? undefined,
    };
  },
};
