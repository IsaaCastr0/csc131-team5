import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleProp, View, ViewStyle } from 'react-native';
import MapView, { type Region } from 'react-native-maps';
import { haversine } from '@/core/geo';
import { useColors } from './appearance';
// Explicit .web path: the drawn map is shared, and it never loads react-native-maps.
import { QuietMap } from './runmap.web';

/**
 * The map behind the Run tab: a real, quiet Apple map on iPhone with the system
 * blue dot where you stand. It does not pan or zoom; it only follows you.
 * Without location permission it falls back to our drawn streets, so the screen
 * never shows a random city.
 * Android draws our streets with a "located" dot: Google Maps needs an API key of
 * our own (Expo Go's key is refused), and a blank grey map looks broken.
 * Web uses runmap.web.tsx, which never loads react-native-maps.
 */
const REAL = Platform.OS === 'ios';

export function RunMap({ granted, style, dotOffset = 0 }: { granted: boolean; style?: StyleProp<ViewStyle>; /** px to push the blue dot below the center */ dotOffset?: number }) {
  const C = useColors();
  const ref = useRef<MapView>(null);
  const [region, setRegion] = useState<Region | null>(null);
  const center = useRef<[number, number] | null>(null);

  useEffect(() => {
    if (!granted || !REAL) return;
    let alive = true;
    const put = (lat: number, lng: number) => {
      if (!alive) return;
      if (!center.current) {
        center.current = [lat, lng];
        setRegion({ latitude: lat, longitude: lng, latitudeDelta: 0.0065, longitudeDelta: 0.0065 });
      } else recenter(lat, lng);
    };
    Location.getLastKnownPositionAsync()
      .then((p) => p && put(p.coords.latitude, p.coords.longitude))
      .catch(() => {});
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      .then((p) => put(p.coords.latitude, p.coords.longitude))
      .catch(() => {});
    return () => {
      alive = false;
    };
    // recenter only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [granted]);

  // Follow the dot, but only when it has moved enough to matter.
  function recenter(lat: number, lng: number) {
    const prev = center.current;
    if (prev && haversine(prev, [lat, lng]) < 25) return;
    center.current = [lat, lng];
    ref.current?.animateCamera({ center: { latitude: lat, longitude: lng } }, { duration: 700 });
  }

  if (!REAL || !granted || !region) {
    return <QuietMap style={style} dot={granted && !REAL} dotOffset={dotOffset} />;
  }

  return (
    <View style={[{ backgroundColor: C.mapBg, overflow: 'hidden' }, style]} pointerEvents="none">
      <MapView
        ref={ref}
        style={{ flex: 1 }}
        initialRegion={region}
        showsUserLocation
        onUserLocationChange={(e) => {
          const c = e.nativeEvent.coordinate;
          if (c) recenter(c.latitude, c.longitude);
        }}
        mapPadding={{ top: dotOffset * 2, right: 0, bottom: 0, left: 0 }}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsCompass={false}
        showsScale={false}
        showsMyLocationButton={false}
        showsPointsOfInterests={false}
        showsBuildings={false}
        showsTraffic={false}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        userInterfaceStyle={C.scheme}
      />
    </View>
  );
}
