// The expo-location adapter of the PhoneLocation port (B87): "while using" only, one reading at
// a time, never in the background. expo-location is loaded lazily: on an app built before it
// (no native module) a top-level import throws and the job screen would crash.
import { requireOptionalNativeModule } from "expo";
import type * as ExpoLocation from "expo-location";
import {
  type PermissionStatus,
  type PhoneLocation,
  pickPhoneLocation,
  type RawPoint,
  RECENT_PLACE,
  sinceConsent,
} from "../status-point";

const toStatus = (status: string): PermissionStatus =>
  status === "granted" || status === "denied" ? status : "undetermined";

const toPoint = (coords: ExpoLocation.LocationObjectCoords): RawPoint => ({
  lat: coords.latitude,
  lng: coords.longitude,
  accuracyMeters: coords.accuracy ?? undefined,
});

async function orUnavailable(ask: () => Promise<{ status: string }>): Promise<PermissionStatus> {
  try {
    return toStatus((await ask()).status);
  } catch {
    // No logger in the app yet; "unavailable" makes the move go with no point.
    return "unavailable";
  }
}

function expoAdapter(Location: typeof ExpoLocation): PhoneLocation {
  return {
    status: () => orUnavailable(Location.getForegroundPermissionsAsync),
    ask: () => orUnavailable(Location.requestForegroundPermissionsAsync),
    current: async () => {
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return toPoint(coords);
    },
    recent: async () => {
      const last = await Location.getLastKnownPositionAsync(RECENT_PLACE);
      return last && toPoint(last.coords);
    },
  };
}

export const phoneLocation: PhoneLocation = sinceConsent(
  pickPhoneLocation(requireOptionalNativeModule("ExpoLocation") !== null, () =>
    expoAdapter(require("expo-location") as typeof ExpoLocation),
  ),
);
