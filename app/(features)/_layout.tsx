import { Stack } from 'expo-router';

export default function FeaturesLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="bingo-new" options={{ presentation: 'modal', animation: 'default' }} />
    </Stack>
  );
}
