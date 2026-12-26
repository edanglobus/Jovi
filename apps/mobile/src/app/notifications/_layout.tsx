import { Stack } from "expo-router";

// The notification center, its settings and the permission explainer.
export default function NotificationsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="settings" />
      {/* A full page, no sheet: Today opens it with nothing under it in this stack (B790). */}
      <Stack.Screen name="permission" />
    </Stack>
  );
}
