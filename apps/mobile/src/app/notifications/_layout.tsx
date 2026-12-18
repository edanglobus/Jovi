import { Stack } from "expo-router";

// The notification center, its settings and the permission explainer.
export default function NotificationsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="permission" options={{ presentation: "modal" }} />
    </Stack>
  );
}
