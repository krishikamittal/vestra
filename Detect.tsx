import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { supabase } from './supabase';
import { Button, c, Chips, Field, s } from './ui';

type Found = { key: number; name: string; category: string; subcategory: string; colour: string; pattern: string; box_2d: number[] };
type Photo = { uri: string; width: number; height: number };

export default function Detect(props: {
  types: Record<string, string[]>;
  upload: (uri: string, fields: object) => Promise<void>;
  onDone: () => void;
}) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [found, setFound] = useState<Found[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [busy, setBusy] = useState('');
  const [viewWidth, setViewWidth] = useState(0);
  const item = found.find((f) => f.key === active);
  const change = (patch: Partial<Found>) => setFound((l) => l.map((f) => (f.key === active ? { ...f, ...patch } : f)));

  const pick = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (r.canceled) return;
      setBusy('Finding your items');
      const small = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 1024 }).renderAsync();
      const jpg = await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
      setPhoto({ uri: jpg.uri, width: jpg.width, height: jpg.height });
      setFound([]);
      const { data, error } = await supabase.functions.invoke('detect', { body: { image: jpg.base64, types: props.types } });
      if (error) {
        const detail = await error.context?.json?.().catch(() => null);
        throw new Error(detail?.error ?? detail?.message ?? error.message);
      }
      const list = (data.items as Found[]).map((f, key) => ({ ...f, key }));
      setFound(list);
      setActive(list[0]?.key ?? null);
      if (!list.length) Alert.alert('Nothing found', 'Tap the photo to add a dot yourself.');
    } catch (e) {
      Alert.alert('Could not detect items', (e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const addDot = (x: number, y: number) => {
    const height = (viewWidth * photo!.height) / photo!.width;
    const cx = (x / viewWidth) * 1000, cy = (y / height) * 1000;
    const key = Date.now();
    const box = [Math.max(0, cy - 120), Math.max(0, cx - 120), Math.min(1000, cy + 120), Math.min(1000, cx + 120)];
    setFound((l) => [...l, { key, name: 'New item', category: 'Tops', subcategory: '', colour: '', pattern: '', box_2d: box }]);
    setActive(key);
  };

  const saveAll = async () => {
    const left: Found[] = [];
    let reason = '';
    for (const [n, f] of found.entries()) {
      setBusy(`Saving ${n + 1} of ${found.length}`);
      try {
        const [y0, x0, y1, x1] = f.box_2d;
        const originX = Math.floor((x0 / 1000) * photo!.width);
        const originY = Math.floor((y0 / 1000) * photo!.height);
        const width = Math.max(1, Math.floor((x1 / 1000) * photo!.width) - originX);
        const height = Math.max(1, Math.floor((y1 / 1000) * photo!.height) - originY);
        const cut = await ImageManipulator.manipulate(photo!.uri).crop({ originX, originY, width, height }).renderAsync();
        const jpg = await cut.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
        const { key, box_2d, ...fields } = f;
        await props.upload(jpg.uri, fields);
      } catch (e) {
        left.push(f);
        reason = (e as Error).message;
      }
    }
    setBusy('');
    if (!left.length) return props.onDone();
    setFound(left);
    setActive(left[0].key);
    Alert.alert(`${left.length} not saved`, reason);
  };

  if (busy)
    return (
      <View style={[s.page, { alignItems: 'center' }]}>
        <ActivityIndicator />
        <Text style={s.p}>{busy}</Text>
      </View>
    );

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={s.title}>Outfit photo</Text>
      <Button title={photo ? 'Choose another photo' : 'Choose a photo'} onPress={pick} />
      {photo && (
        <View onLayout={(e) => setViewWidth(e.nativeEvent.layout.width)}>
          <Pressable onPress={(e) => addDot(e.nativeEvent.locationX, e.nativeEvent.locationY)}>
            <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: photo.width / photo.height }} />
          </Pressable>
          {found.map((f) => (
            <Pressable key={f.key} accessibilityLabel={f.name} onPress={() => setActive(f.key)} hitSlop={12}
              style={{
                position: 'absolute', width: 22, height: 22, borderRadius: 11, marginLeft: -11, marginTop: -11,
                left: `${(f.box_2d[1] + f.box_2d[3]) / 20}%`, top: `${(f.box_2d[0] + f.box_2d[2]) / 20}%`,
                borderWidth: 3, borderColor: 'white', backgroundColor: f.key === active ? c.green : c.soft,
                transform: [{ scale: f.key === active ? 1.4 : 1 }],
              }} />
          ))}
        </View>
      )}
      {photo && <Text style={s.p}>Tap a dot to check it. Tap elsewhere on the photo to add one.</Text>}
      {item && (
        <View style={{ gap: 14 }}>
          <Field label="Name" value={item.name} onChange={(name) => change({ name })} />
          <Chips label="Category" options={Object.keys(props.types)} selected={[item.category]} onPress={(category) => change({ category, subcategory: '' })} />
          {!!props.types[item.category]?.length && (
            <Chips label="Type" options={props.types[item.category]} selected={[item.subcategory]} onPress={(subcategory) => change({ subcategory })} />
          )}
          <Pressable onPress={() => { setFound(found.filter((f) => f.key !== active)); setActive(null); }}>
            <Text style={{ color: '#9B2C2C' }}>Remove this dot</Text>
          </Pressable>
        </View>
      )}
      {!!found.length && <Button title={`Save ${found.length} items`} onPress={saveAll} />}
      <Pressable onPress={props.onDone}><Text style={s.p}>Back to wardrobe</Text></Pressable>
    </ScrollView>
  );
}
