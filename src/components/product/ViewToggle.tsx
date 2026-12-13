// Cards or list (the website's ViewToggle; design: the white pill with two 40×38 buttons, the chosen
// one navy). The choice is remembered on the phone (src/storage/prefs.ts).
import LayoutGrid from 'lucide-react-native/icons/layout-grid';
import { Pressable, StyleSheet, View } from 'react-native';

import { MenuIcon } from '@/components/ink/icons';
import { targetSlop } from '@/components/ui/target';
import type { ProductView } from '@/lib/product-view';
import { colors } from '@/theme/tokens';

export function ViewToggle({ view, onChange }: { view: ProductView; onChange: (view: ProductView) => void }) {
  const option = (value: ProductView, label: string) => {
    const on = view === value;
    const color = on ? colors.surface : colors.navy;
    return (
      <Pressable
        onPress={() => onChange(value)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        hitSlop={targetSlop(OPTION.height, OPTION.width)}
        style={[styles.option, on && styles.on]}
      >
        {value === 'grid' ? <LayoutGrid size={18} color={color} strokeWidth={2} /> : <MenuIcon size={18} color={color} />}
      </Pressable>
    );
  };
  return (
    <View style={styles.pill}>
      {option('grid', 'Card view')}
      {option('list', 'List view')}
    </View>
  );
}

const OPTION = { width: 40, height: 38 };

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 999, padding: 3 },
  option: { ...OPTION, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: colors.navy },
});
