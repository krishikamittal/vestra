import { useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { assist, Mic, oops, pickImage } from './assist';
import { supabase } from './supabase';
import Wishlist from './Wishlist';
import { Button, s } from './ui';

const stores: [string, (q: string) => string][] = [
  ['Myntra', (q) => `https://www.myntra.com/${q.replace(/%20/g, '-')}?rawQuery=${q}`],
  ['Nykaa Fashion', (q) => `https://www.nykaafashion.com/catalogsearch/result/?q=${q}`],
  ['Amazon', (q) => `https://www.amazon.in/s?k=${q}`],
];

export default function Look({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ summary: string; query: string; advice?: string } | null>(null);
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);

  const search = async (image: boolean) => {
    try {
      const file = image ? await pickImage() : null;
      if (image ? !file : !text.trim()) return;
      setBusy(true);
      setFound(null);
      setPhoto(file ?? '');
      const me = await supabase.from('style_profiles').select('skin_tone,undertone,height,fit,likes,dislikes').maybeSingle();
      const about = `Shopper profile: ${JSON.stringify(me.data ?? {})}`;
      setFound(await assist(file ? { mode: 'look', file, mime: 'image/jpeg', text: about } : { mode: 'look', text: `${text}\n${about}` }));
    } catch (e) {
      oops(e);
    }
    setBusy(false);
  };

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Pressable onPress={onBack}><Text style={s.p}>Back</Text></Pressable>
      <Text style={s.title}>Find my look</Text>
      <TextInput style={[s.input, { minHeight: 70 }]} multiline placeholder="Describe the item or aesthetic" value={text} onChangeText={setText} />
      <Mic onText={setText} />
      <Button title="Search from description" onPress={() => search(false)} />
      <Button title="Search from a screenshot or photo" onPress={() => search(true)} />
      {!!photo && <Image source={{ uri: `data:image/jpeg;base64,${photo}` }} style={{ height: 220 }} resizeMode="contain" />}
      {busy && <ActivityIndicator />}
      {found && !busy && (
        <View style={s.block}>
          <Text style={s.p}>{found.summary}</Text>
          <Text style={s.h}>{found.query}</Text>
          {!!found.advice && <Text style={s.p}>{found.advice}</Text>}
          {stores.map(([name, url]) => (
            <Button key={name} title={`Search ${name}`} onPress={() => Linking.openURL(url(encodeURIComponent(found.query))).catch(oops)} />
          ))}
        </View>
      )}
      <Wishlist />
    </ScrollView>
  );
}
