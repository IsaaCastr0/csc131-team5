import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from '@/state/store';
import { Shell } from '@/ui/frame';
import { SheetHost } from '@/ui/sheet';
import { AppearanceProvider, useColors } from '@/ui/appearance';
import { Launch } from '@/ui/launch';

function Gate() {
  const { ready, state } = useStore();
  const C = useColors();
  // Lacey opens the app for people who already have a plan; new people meet her in the onboarding.
  const launch = <Launch ready={ready} play={!!state.profile && !state.active} />;
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }}>{launch}</View>;
  return (
    <SheetHost>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="warmup" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="run/live" options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'slide_from_bottom', contentStyle: { backgroundColor: C.bg } }} />
        <Stack.Screen name="run/[id]" options={{ animation: 'slide_from_right' }} />
      </Stack>
      {launch}
    </SheetHost>
  );
}

function ThemedStatusBar() {
  const C = useColors();
  return <StatusBar style={C.statusBar} />;
}

export default function Root() {
  return (
    <SafeAreaProvider>
      <AppearanceProvider>
        <ThemedStatusBar />
        <Shell>
          <StoreProvider>
            <Gate />
          </StoreProvider>
        </Shell>
      </AppearanceProvider>
    </SafeAreaProvider>
  );
}
