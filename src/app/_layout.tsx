import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from '@/state/store';
import { Shell } from '@/ui/frame';
import { SheetHost } from '@/ui/sheet';
import { C } from '@/ui/theme';

function Gate() {
  const { ready } = useStore();
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <SheetHost>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="warmup" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="run/live" options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'slide_from_bottom', contentStyle: { backgroundColor: '#000' } }} />
        <Stack.Screen name="run/[id]" options={{ animation: 'slide_from_right' }} />
      </Stack>
    </SheetHost>
  );
}

export default function Root() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Shell>
        <StoreProvider>
          <Gate />
        </StoreProvider>
      </Shell>
    </SafeAreaProvider>
  );
}
