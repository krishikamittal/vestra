import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { supabase } from './supabase';
import { Button, c, Chips, s } from './ui';

type Item = { id: string; name: string; category: string; subcategory: string; image_path: string; url?: string };
type Result = { path: string; url: string };
const kind = (i: Item) => {
  if (i.category === 'Tops' || ['Blouse', 'Kurta'].includes(i.subcategory)) return 'tops';
  if (i.category === 'Bottoms') return 'bottoms';
  if (i.category === 'Dresses' || ['Saree', 'Lehenga', 'Salwar suit'].includes(i.subcategory)) return 'one-pieces';
  return null;
};
const types: Record<string, string> = { 'Laid flat': 'flat-lay', 'Worn by a person': 'model' };
const oops = (e: unknown) => Alert.alert('Try-on', (e as Error).message);

export default function TryOn({ userId, onBack }: { userId: string; onBack: () => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [person, setPerson] = useState<{ path: string; url: string } | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [type, setType] = useState('Laid flat');
  const [results, setResults] = useState<Result[]>([]);
  const [base, setBase] = useState<Result | null>(null);
  const [busy, setBusy] = useState('Loading');
  const [product, setProduct] = useState<{ path: string; uri: string } | null>(null);
  const [productKind, setProductKind] = useState('Top');
  const [compare, setCompare] = useState(false);
  const files = supabase.storage.from('wardrobe');
  const folder = `${userId}/person`;

  const loadPerson = async () => {
    const list = await files.list(folder, { sortBy: { column: 'name', order: 'desc' } });
    if (list.error) throw list.error;
    if (!list.data.length) return setPerson(null);
    const path = `${folder}/${list.data[0].name}`;
    const signed = await files.createSignedUrl(path, 3600);
    if (signed.error) throw signed.error;
    setPerson({ path, url: signed.data.signedUrl });
  };

  useEffect(() => {
    (async () => {
      await loadPerson();
      const w = await supabase.from('wardrobe_items').select('id,name,category,subcategory,image_path');
      if (w.error) throw w.error;
      const rows = (w.data as Item[]).filter(kind);
      if (rows.length) {
        const urls = await files.createSignedUrls(rows.map((r) => r.image_path), 3600);
        if (urls.error) throw urls.error;
        rows.forEach((r, i) => (r.url = urls.data[i].signedUrl ?? undefined));
      }
      setItems(rows);
    })().catch(oops).finally(() => setBusy(''));
  }, []);

  const removePhotos = async () => {
    const list = await files.list(folder);
    if (list.error) throw list.error;
    if (list.data.length) {
      const r = await files.remove(list.data.map((f) => `${folder}/${f.name}`));
      if (r.error) throw r.error;
    }
    setPerson(null);
    setBase(null);
    setResults([]);
  };

  const pickPerson = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (r.canceled) return;
      setBusy('Saving your photo');
      const image = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 1024 }).renderAsync();
      const jpg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
      const bytes = await (await fetch(jpg.uri)).arrayBuffer();
      await removePhotos();
      const up = await files.upload(`${folder}/${Date.now()}.jpg`, bytes, { contentType: 'image/jpeg' });
      if (up.error) throw up.error;
      await loadPerson();
    } catch (e) {
      oops(e);
    } finally {
      setBusy('');
    }
  };

  const pickProduct = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (r.canceled) return;
      setBusy('Saving the product photo');
      const image = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 1024 }).renderAsync();
      const jpg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
      const path = `${userId}/products/${Date.now()}.jpg`;
      const up = await files.upload(path, await (await fetch(jpg.uri)).arrayBuffer(), { contentType: 'image/jpeg' });
      if (up.error) throw up.error;
      setProduct({ path, uri: jpg.uri });
      setItem(null);
    } catch (e) {
      oops(e);
    } finally {
      setBusy('');
    }
  };

  const run = async (again: boolean) => {
    if (!person || (!item && !product)) return Alert.alert('Try-on', 'Add your photo and pick a garment first.');
    setBusy('Creating preview. This can take a minute or two.');
    try {
      const { data, error } = await supabase.functions.invoke('tryon', {
        body: { personPath: base?.path ?? person.path, itemId: item?.id, productPath: product?.path, category: product ? ({ Top: 'tops', Bottom: 'bottoms', 'Full outfit': 'one-pieces' } as Record<string, string>)[productKind] : kind(item!), photoType: types[type], again },
      });
      if (error) {
        const detail = await error.context?.json?.().catch(() => null);
        throw new Error(detail?.error ?? detail?.message ?? error.message);
      }
      setResults((l) => [data, ...l.filter((r) => r.path !== data.path)].slice(0, 4));
    } catch (e) {
      oops(e);
    } finally {
      setBusy('');
    }
  };

  if (busy)
    return (
      <View style={[s.page, { alignItems: 'center' }]}>
        <ActivityIndicator />
        <Text style={s.p}>{busy}</Text>
      </View>
    );

  return (
    <ScrollView contentContainerStyle={s.page}>
      <Pressable onPress={onBack}><Text style={s.p}>Back</Text></Pressable>
      <Text style={s.title}>Virtual try-on</Text>
      <Text style={s.p}>Your photo is stored privately in your account and sent to a public Hugging Face demo to make previews. Previews are illustrations, not a fit guarantee.</Text>
      {person && <Image source={{ uri: person.url }} style={{ height: 260 }} resizeMode="contain" />}
      <Button title={person ? 'Replace my photo' : 'Add a full-body photo'} onPress={pickPerson} />
      {person && <Pressable onPress={() => removePhotos().catch(oops)}><Text style={{ color: '#9B2C2C' }}>Delete my photo</Text></Pressable>}
      <Text style={s.h}>Pick a garment</Text>
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
        {items.map((i) => (
          <Pressable key={i.id} onPress={() => { setItem(i); setProduct(null); }} accessibilityLabel={i.name}>
            <Image source={{ uri: i.url }} style={{ width: 90, height: 120, borderWidth: 3, borderColor: item?.id === i.id ? c.green : 'transparent' }} />
          </Pressable>
        ))}
      </ScrollView>
      <Button title="Use a new product photo" onPress={pickProduct} />
      {product && (
        <>
          <Image source={{ uri: product.uri }} style={{ height: 180 }} resizeMode="contain" />
          <Chips label="What is it?" options={['Top', 'Bottom', 'Full outfit']} selected={[productKind]} onPress={setProductKind} />
        </>
      )}
      <Chips label="How is the garment photographed?" options={Object.keys(types)} selected={[type]} onPress={setType} />
      {base && <Pressable onPress={() => setBase(null)}><Text style={s.h}>Adding to a preview. Tap to use your own photo instead.</Text></Pressable>}
      <Button title="Create preview" onPress={() => run(false)} />
      {results.length > 1 && <Pressable onPress={() => setCompare(!compare)}><Text style={s.h}>{compare ? 'Show one at a time' : 'Compare the latest two'}</Text></Pressable>}
      {compare && results.length > 1 && (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {results.slice(0, 2).map((r) => <Image key={r.path} source={{ uri: r.url }} style={{ flex: 1, height: 300 }} resizeMode="contain" />)}
        </View>
      )}
      {results.map((r, n) => (
        <View key={r.path} style={{ gap: 8 }}>
          <Image source={{ uri: r.url }} style={{ height: 460 }} resizeMode="contain" />
          <Button title="Add another garment to this" onPress={() => setBase(r)} />
          {n === 0 && <Pressable onPress={() => run(true)}><Text style={s.p}>Regenerate with the current selection</Text></Pressable>}
        </View>
      ))}
    </ScrollView>
  );
}
