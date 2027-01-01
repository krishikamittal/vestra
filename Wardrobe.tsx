import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import Detect from './Detect';
import { supabase } from './supabase';
import { Button, Chips, Field, s } from './ui';

type Item = {
  id: string; image_path: string; name: string; category: string; subcategory: string; colour: string; pattern: string;
  style: string; occasion: string; location: string; price_paise: number | null;
  favourite: boolean; wear_count: number; last_worn: string | null; url?: string;
};
const types: Record<string, string[]> = {
  Tops: ['T-shirt', 'Shirt', 'Top', 'Sweater', 'Jacket'],
  Bottoms: ['Jeans', 'Trousers', 'Skirt', 'Shorts', 'Palazzo'],
  Dresses: ['Short dress', 'Midi dress', 'Long dress', 'Gown', 'Jumpsuit'],
  'Indian wear': ['Saree', 'Blouse', 'Kurta', 'Lehenga', 'Salwar suit', 'Dupatta'],
  Footwear: ['Sneakers', 'Formal shoes', 'Heels', 'Flats and sandals', 'Boots', 'Juttis'],
  Jewellery: ['Earrings', 'Necklace', 'Ring', 'Bracelet or bangle', 'Anklet', 'Watch'],
  Bags: ['Handbag', 'Tote', 'Backpack', 'Clutch', 'Sling bag'],
  Sunglasses: [],
  'Belts, scarves and hair': ['Belt', 'Scarf', 'Hair accessory'],
};
const categories = Object.keys(types);
const fail = (e: unknown) => Alert.alert('Something went wrong', (e as { message?: string }).message ?? 'Try again.');

async function upload(uri: string, userId: string, fields: object = {}) {
  const image = await ImageManipulator.manipulate(uri).resize({ width: 1024 }).renderAsync();
  const jpg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
  const bytes = await (await fetch(jpg.uri)).arrayBuffer();
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
  const files = supabase.storage.from('wardrobe');
  const up = await files.upload(path, bytes, { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  let tags: object = fields;
  if (!Object.keys(fields).length) {
    // AI tagging; if it fails the item is still saved as "New item"
    const small = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
    const { data } = await supabase.functions.invoke('detect', { body: { image: small.base64, types } });
    const area = (b: number[]) => (b[2] - b[0]) * (b[3] - b[1]);
    const best = data?.items?.sort((a: any, b: any) => area(b.box_2d) - area(a.box_2d))[0];
    if (best) {
      const { box_2d, ...found } = best;
      tags = found;
    }
  }
  const row = await supabase.from('wardrobe_items').insert({ ...tags, image_path: path });
  if (row.error) {
    await files.remove([path]);
    throw row.error;
  }
}

export default function Wardrobe({ userId }: { userId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState('Loading');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [editing, setEditing] = useState<Item | null>(null);
  const [price, setPrice] = useState('');
  const [detecting, setDetecting] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('wardrobe_items').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      const rows = data as Item[];
      if (rows.length) {
        const signed = await supabase.storage.from('wardrobe').createSignedUrls(rows.map((r) => r.image_path), 3600);
        if (signed.error) throw signed.error;
        rows.forEach((r, i) => (r.url = signed.data[i].signedUrl ?? undefined));
      }
      setItems(rows);
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const add = async (camera: boolean) => {
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
        return Alert.alert('Camera access is off', 'Allow it for Expo Go in iPhone Settings.');
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10,
            preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible });
      if (result.canceled) return;
      const errors: string[] = [];
      for (const [i, a] of result.assets.entries()) {
        setBusy(`Uploading ${i + 1} of ${result.assets.length}`);
        try {
          await upload(a.uri, userId);
        } catch (e) {
          errors.push(`Photo ${i + 1}: ${(e as { message?: string }).message ?? 'unknown error'}`);
        }
      }
      if (errors.length)
        Alert.alert(`${result.assets.length - errors.length} of ${result.assets.length} added`, errors.slice(0, 3).join('\n'));
    } catch (e) {
      fail(e);
    }
    await load();
  };

  const open = (item: Item) => {
    setEditing(item);
    setPrice(item.price_paise == null ? '' : String(item.price_paise / 100));
  };
  const change = (patch: Partial<Item>) => setEditing((old) => old && { ...old, ...patch });

  const save = async () => {
    const rupees = price.trim() === '' ? null : Number(price);
    if (rupees !== null && !(rupees >= 0)) return Alert.alert('Enter the price as a number');
    const { id, url, ...fields } = editing!;
    const { error } = await supabase.from('wardrobe_items')
      .update({ ...fields, price_paise: rupees === null ? null : Math.round(rupees * 100) }).eq('id', id);
    if (error) return fail(error);
    setEditing(null);
    load();
  };

  const remove = () =>
    Alert.alert('Delete this item?', 'The photo is deleted too.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const photo = await supabase.storage.from('wardrobe').remove([editing!.image_path]);
        if (photo.error) return fail(photo.error);
        const { error } = await supabase.from('wardrobe_items').delete().eq('id', editing!.id);
        if (error) return fail(error);
        setEditing(null);
        load();
      } },
    ]);

  if (detecting)
    return <Detect types={types} upload={(uri, fields) => upload(uri, userId, fields)} onDone={() => { setDetecting(false); load(); }} />;

  if (busy)
    return (
      <View style={[s.page, { alignItems: 'center' }]}>
        <ActivityIndicator />
        <Text style={s.p}>{busy}</Text>
      </View>
    );

  if (editing) {
    const text = (label: string, key: 'name' | 'colour' | 'pattern' | 'style' | 'occasion' | 'location') => (
      <Field label={label} value={editing[key]} onChange={(v) => change({ [key]: v })} />
    );
    const today = new Date().toLocaleDateString('en-CA');
    return (
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Image source={{ uri: editing.url }} style={{ height: 300 }} resizeMode="contain" />
        {text('Name', 'name')}
        <Chips label="Category" options={categories} selected={[editing.category]} onPress={(category) => category !== editing.category && change({ category, subcategory: '' })} />
        {!!types[editing.category]?.length && (
          <Chips label="Type" options={types[editing.category]} selected={[editing.subcategory]} onPress={(subcategory) => change({ subcategory })} />
        )}
        {text('Colour', 'colour')}
        {text('Pattern', 'pattern')}
        {text('Style', 'style')}
        {text('Occasion', 'occasion')}
        {text('Where you keep it', 'location')}
        <Field label="Price in rupees" value={price} onChange={setPrice} />
        <Chips label="Favourite" options={['Yes', 'No']} selected={[editing.favourite ? 'Yes' : 'No']} onPress={(o) => change({ favourite: o === 'Yes' })} />
        <Text style={s.p}>Worn {editing.wear_count} times. Last worn: {editing.last_worn ?? 'never'}</Text>
        <Pressable onPress={() => editing.last_worn !== today && change({ wear_count: editing.wear_count + 1, last_worn: today })}>
          <Text style={s.h}>+ Worn today</Text>
        </Pressable>
        {editing.subcategory && editing.colour ? (() => {
          const same = items.filter((i) => i.id !== editing.id && i.subcategory === editing.subcategory && i.colour.trim().toLowerCase() === editing.colour.trim().toLowerCase());
          return same.length ? <Text style={s.p}>You may already own something similar: {same.map((i) => i.name).join(', ')}</Text> : null;
        })() : null}
        <Button title="Save item" onPress={save} />
        <Pressable onPress={() => setEditing(null)}><Text style={s.p}>Cancel</Text></Pressable>
        <Pressable onPress={remove}><Text style={{ color: '#9B2C2C' }}>Delete item</Text></Pressable>
      </ScrollView>
    );
  }

  const q = search.trim().toLowerCase();
  const shown = items.filter((i) =>
    (filter === 'All' || (filter === 'Favourites' ? i.favourite : i.category === filter)) &&
    [i.name, i.subcategory, i.colour, i.pattern, i.style, i.occasion].join(' ').toLowerCase().includes(q));

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>Wardrobe</Text>
      <Button title="Add from an outfit photo" onPress={() => setDetecting(true)} />
      <Button title="Add from gallery" onPress={() => add(false)} />
      <Button title="Take a photo" onPress={() => add(true)} />
      <Field label="Search" value={search} onChange={setSearch} />
      <Chips label="Show" options={['All', 'Favourites', ...categories]} selected={[filter]} onPress={setFilter} />
      {!shown.length && <Text style={s.p}>{items.length ? 'No items match.' : 'No clothes yet. Add your first photo.'}</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16 }}>
        {shown.map((i) => (
          <Pressable key={i.id} style={{ width: '48%' }} onPress={() => open(i)}>
            <Image source={{ uri: i.url }} style={{ aspectRatio: 3 / 4, borderRadius: 4 }} />
            <Text style={s.p} numberOfLines={1}>{i.name}{i.favourite ? ' ★' : ''}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
