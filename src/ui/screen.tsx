import { ReactNode } from 'react';
import { ScrollView, StyleProp, View, ViewStyle } from 'react-native';
import { makeStyles, useColors } from './appearance';
import { useFrame } from './frame';
import { T } from './kit';

/** Top padding every tab screen uses, so titles line up across tabs. */
export function useTopPad() {
  const frame = useFrame();
  return frame.insets.top + (frame.mode === 'web' ? 84 : 12);
}

/** Bottom padding that clears the floating pill tab bar. */
export function useBottomPad() {
  const frame = useFrame();
  return frame.mode === 'web' ? 60 : frame.insets.bottom + 110;
}

/** The big tab title ("Home", "Activity"...) with an optional small line under it and something on the right. */
export function ScreenHeader({ title, sub, right, style }: { title: string; sub?: string; right?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.head, style]}>
      <View style={{ flex: 1 }}>
        {sub ? <T style={styles.sub}>{sub}</T> : null}
        <T style={styles.title} accessibilityRole="header">
          {title}
        </T>
      </View>
      {right}
    </View>
  );
}

/** A scrolling tab page with the shared header and paddings. */
export function TabPage({ title, sub, right, children, contentStyle }: { title: string; sub?: string; right?: ReactNode; children: ReactNode; contentStyle?: StyleProp<ViewStyle> }) {
  const C = useColors();
  const top = useTopPad();
  const bottom = useBottomPad();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={[{ paddingTop: top, paddingBottom: bottom, paddingHorizontal: 16, alignItems: 'center' }, contentStyle]}
      showsVerticalScrollIndicator={false}>
      <View style={{ width: '100%', maxWidth: 560, gap: 12 }}>
        <ScreenHeader title={title} sub={sub} right={right} />
        {children}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((C) => ({
  head: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 6, paddingHorizontal: 4 },
  sub: { color: C.grey, fontSize: 15, marginBottom: 2 },
  title: { color: C.ink, fontSize: 36, fontWeight: '800', letterSpacing: -1.2 },
}));
