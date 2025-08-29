import { Stack } from "expo-router";

export default function RootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* This points to app/index.tsx */}
      <Stack.Screen name="index" />
    </Stack>
  );
}
