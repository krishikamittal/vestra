import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import { today } from './Calendar';
import { supabase } from './supabase';
import { Button, Field, s } from './ui';

type Wish = { id: string; name: string; url: string; price_paise: number | null; bought: boolean };
const fail = (e: { message: string }) => Alert.alert('Wishlist', e.message);

export default function Wishlist() {
  const [list, setList] = useState<Wish[]>([]);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [price, setPrice] = useState('');

  const load = useCallback(async () => {
    const r = await supabase.from('wishlist').select('*').order('created_at', { ascending: false });
    if (r.error) return fail(r.error);
    setList(r.data as Wish[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    const p = price.trim() ? Math.round(Number(price) * 100) : null;
    if (!name.trim() || (p !== null && !(p >= 0)) || (url.trim() && !url.trim().startsWith('https://')))
      return Alert.alert('Wishlist', 'Enter a name. Price must be a number and the link must start with https://');
    const r = await supabase.from('wishlist').insert({ name, url: url.trim(), price_paise: p });
    if (r.error) return fail(r.error);
    setName(''); setUrl(''); setPrice('');
    load();
  };

  const buy = (w: Wish) =>
    Alert.alert('Record this purchase?', `${w.name}: ₹${w.price_paise! / 100}, today`, [
      { text: 'Cancel' },
      { text: 'Yes, I bought it', onPress: async () => {
        const marked = await supabase.from('wishlist').update({ bought: true }).eq('id', w.id).eq('bought', false).select();
        if (marked.error) return fail(marked.error);
        if (marked.data.length) {
          const r = await supabase.from('expenses').insert({ name: w.name, category: 'Clothing', amount_paise: w.price_paise, spent_on: today() });
          if (r.error) {
            await supabase.from('wishlist').update({ bought: false }).eq('id', w.id);
            return fail(r.error);
          }
        }
        load();
      } },
    ]);

  return (
    <View style={{ gap: 14 }}>
      <Text style={s.title}>Wishlist</Text>
      <Field label="Item name" value={name} onChange={setName} />
      <Field label="Product link (optional)" value={url} onChange={setUrl} />
      <Field label="Price you saw, in rupees" value={price} onChange={setPrice} />
      <Button title="Add to wishlist" onPress={add} />
      {list.map((w) => (
        <View key={w.id} style={s.block}>
          <Text style={s.h}>{w.name}{w.price_paise != null ? ` · ₹${w.price_paise / 100}` : ''}</Text>
          {!!w.url && <Pressable onPress={() => Linking.openURL(w.url).catch(fail)}><Text style={s.p}>Open product</Text></Pressable>}
          {w.bought ? <Text style={s.p}>Bought</Text> : !!w.price_paise && <Pressable onPress={() => buy(w)}><Text style={s.h}>I bought it</Text></Pressable>}
          <Pressable onPress={async () => { const r = await supabase.from('wishlist').delete().eq('id', w.id); if (r.error) fail(r.error); load(); }}>
            <Text style={s.p}>Remove</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
