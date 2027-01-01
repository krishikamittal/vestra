import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export const c = { bg: '#F8F5EF', ink: '#1C1B19', soft: '#6F6A62', line: '#D9D2C5', sand: '#EFE9DE', green: '#24392F' };
export const serif = 'Didot';

export const s = StyleSheet.create({
  page: { padding: 24, paddingBottom: 48, gap: 22 },
  title: { fontSize: 36, lineHeight: 44, fontFamily: serif, color: c.ink },
  h: { fontSize: 18, fontFamily: 'Georgia', color: c.ink },
  p: { fontSize: 15, lineHeight: 22, color: c.soft },
  input: { borderBottomWidth: 1, borderColor: c.line, paddingVertical: 10, fontSize: 16, color: c.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: c.line, borderRadius: 2, paddingHorizontal: 14, paddingVertical: 10 },
  button: { backgroundColor: c.ink, padding: 17, borderRadius: 2, alignItems: 'center' },
  block: { backgroundColor: c.sand, padding: 20, borderRadius: 2, borderTopWidth: 1, borderColor: c.ink, gap: 8 },
});

export function Field(p: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View>
      <Text style={s.h}>{p.label}</Text>
      <TextInput style={s.input} value={p.value} onChangeText={p.onChange} accessibilityLabel={p.label} />
    </View>
  );
}

export function Chips(p: { label: string; options: string[]; selected: string[]; onPress: (o: string) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.h}>{p.label}</Text>
      <View style={s.row}>
        {p.options.map((o) => {
          const on = p.selected.includes(o);
          return (
            <Pressable key={o} onPress={() => p.onPress(o)} accessibilityState={{ selected: on }}
              style={[s.chip, on && { backgroundColor: c.ink, borderColor: c.ink }]}>
              <Text style={{ color: on ? c.bg : c.ink }}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Button(p: { title: string; onPress: () => void }) {
  return (
    <Pressable style={s.button} onPress={p.onPress} accessibilityRole="button">
      <Text style={{ color: c.bg, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase' }}>{p.title}</Text>
    </Pressable>
  );
}
