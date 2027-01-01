import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { Mic } from './assist';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from './supabase';
import { Button, c, s } from './ui';

type Outfit = { title: string; direction: string; makeup: string; item_ids: string[] };
type Message = { role: string; body: string; outfits: Outfit[] };
type Item = { id: string; name: string; image_path: string; url?: string };

export default function Stylist({ draft }: { draft: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [items, setItems] = useState<Record<string, Item>>({});
  const [text, setText] = useState(draft);
  const [busy, setBusy] = useState(true);
  const [saved, setSaved] = useState<string[]>([]);
  const [speak, setSpeak] = useState(false);
  const [voices, setVoices] = useState<Speech.Voice[]>([]);
  const [voice, setVoice] = useState(0);
  const [rate, setRate] = useState(1);
  useEffect(() => {
    Speech.getAvailableVoicesAsync().then((v) => setVoices(v.filter((x) => x.language.startsWith('en')))).catch(() => {});
    return () => { Speech.stop(); };
  }, []);
  const say = (words: string, v = voice, r = rate) => {
    Speech.stop();
    Speech.speak(words, { voice: voices[v]?.identifier, rate: r });
  };
  const insets = useSafeAreaInsets();
  const [city, setCity] = useState('');
  useEffect(() => { AsyncStorage.getItem('city').then((v) => v && setCity(v)).catch(() => {}); }, []);
  const weather = async () => {
    if (!city.trim()) return '';
    try {
      const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(city.trim())}`)).json();
      const place = g.results?.[0];
      if (!place) return '';
      const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&timezone=auto&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=7`)).json();
      return `${place.name}, next 7 days: ${JSON.stringify(w.daily ?? {})}`;
    } catch {
      return '';
    }
  };
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    (async () => {
      const m = await supabase.from('stylist_messages').select('role,body,outfits').order('id', { ascending: false }).limit(30);
      const w = await supabase.from('wardrobe_items').select('id,name,image_path');
      if (m.error || w.error) throw m.error ?? w.error;
      const rows = w.data as Item[];
      if (rows.length) {
        const urls = await supabase.storage.from('wardrobe').createSignedUrls(rows.map((r) => r.image_path), 3600);
        if (urls.error) throw urls.error;
        rows.forEach((r, i) => (r.url = urls.data[i].signedUrl ?? undefined));
      }
      setItems(Object.fromEntries(rows.map((r) => [r.id, r])));
      setMessages((m.data as Message[]).reverse());
    })()
      .catch((e) => Alert.alert('Could not load the stylist', e.message))
      .finally(() => setBusy(false));
  }, []);

  const send = async (message: string) => {
    if (!message.trim() || busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('stylist', { body: { message, today: new Date().toDateString(), weather: await weather() } });
      if (error) {
        const detail = await error.context?.json?.().catch(() => null);
        throw new Error(detail?.error ?? detail?.message ?? error.message);
      }
      setMessages((l) => [...l, { role: 'user', body: message, outfits: [] }, { role: 'stylist', ...data }]);
      setText('');
      if (speak) say(data.body);
    } catch (e) {
      Alert.alert('Stylist could not answer', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = async (o: Outfit, key: string) => {
    if (saved.includes(key)) return;
    setSaved((l) => [...l, key]);
    const row = await supabase.from('outfits').insert({ title: o.title, makeup: o.makeup }).select('id').single();
    let error = row.error;
    if (!error) {
      error = (await supabase.from('outfit_items').insert(o.item_ids.map((item_id) => ({ outfit_id: row.data!.id, item_id })))).error;
      if (error) await supabase.from('outfits').delete().eq('id', row.data!.id);
    }
    if (error) {
      setSaved((l) => l.filter((k) => k !== key));
      Alert.alert('Could not save', error.message);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={insets.top}>
      <ScrollView ref={scroll} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd()}>
        <Text style={s.title}>Stylist</Text>
        <View style={s.row}>
          <Pressable style={s.chip} onPress={() => { Speech.stop(); setSpeak(!speak); }}>
            <Text>Spoken replies: {speak ? 'on' : 'off'}</Text>
          </Pressable>
          <Pressable style={s.chip} onPress={() => { const v = (voice + 1) % (voices.length || 1); setVoice(v); say('This is how I sound.', v); }}>
            <Text>Voice: {voices[voice]?.name ?? 'default'}</Text>
          </Pressable>
          <Pressable style={s.chip} onPress={() => { const r = rate >= 1.25 ? 0.75 : rate + 0.25; setRate(r); say('This is my speed.', voice, r); }}>
            <Text>Speed: {rate}x</Text>
          </Pressable>
        </View>
        <TextInput style={s.input} value={city} placeholder="Your city, for weather" onChangeText={(v) => { setCity(v); AsyncStorage.setItem('city', v).catch(() => {}); }} />
        {!messages.length && !busy && <Text style={s.p}>Try: “I have college tomorrow. Give me something comfortable.”</Text>}
        {messages.map((m, n) => (
          <View key={n} style={{ gap: 12 }}>
            <Text style={m.role === 'user' ? [s.h, { textAlign: 'right' }] : s.p}>{m.body}</Text>
            {m.outfits.map((o, k) => (
              <View key={k} style={s.block}>
                <Text style={s.h}>{o.direction ? `${o.direction}: ` : ''}{o.title}</Text>
                <View style={s.row}>
                  {o.item_ids.map((id) => items[id] && (
                    <View key={id} style={{ width: 90 }}>
                      <Image source={{ uri: items[id].url }} style={{ width: 90, height: 120, borderRadius: 2 }} />
                      <Text style={{ fontSize: 12, color: c.soft }} numberOfLines={1}>{items[id].name}</Text>
                    </View>
                  ))}
                </View>
                {!!o.makeup && <Text style={s.p}>Makeup: {o.makeup}</Text>}
                <View style={s.row}>
                  {['footwear', 'jewellery', 'bottom'].map((part) => (
                    <Pressable key={part} style={s.chip} onPress={() => send(`Change only the ${part} in "${o.title}".`)}>
                      <Text>Change {part}</Text>
                    </Pressable>
                  ))}
                </View>
                <Button title={saved.includes(`${n}-${k}`) ? 'Saved' : 'Save outfit'} onPress={() => save(o, `${n}-${k}`)} />
              </View>
            ))}
          </View>
        ))}
        {busy && <ActivityIndicator />}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
        <TextInput style={[s.input, { maxHeight: 110 }]} multiline value={text} onChangeText={setText} placeholder="Ask your stylist" />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Mic onText={setText} />
        <Pressable onPress={() => send(text)} style={{ padding: 10 }}><Text style={[s.h, { color: c.green }]}>Send</Text></Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
