import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { supabase } from './supabase';
import { Button, Field, s } from './ui';

type Outfit = { id: string; title: string; favourite: boolean; outfit_items: { wardrobe_items: { id: string; name: string; wear_count: number; last_worn: string | null } }[] };
type Plan = { id: string; day: string; event: string; outfit_id: string; worn: boolean };
export const today = () => new Date().toLocaleDateString('en-CA');
export const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const fail = (e: { message: string } | null) => e && Alert.alert('Calendar', e.message);

export default function Calendar() {
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [day, setDay] = useState(today());
  const [event, setEvent] = useState('');

  const load = useCallback(async () => {
    const o = await supabase.from('outfits').select('id,title,favourite,outfit_items(wardrobe_items(id,name,wear_count,last_worn))');
    const p = await supabase.from('plans').select('*').order('day', { ascending: false });
    if (o.error || p.error) return fail(o.error ?? p.error);
    setOutfits((o.data as unknown as Outfit[]).sort((a, b) => Number(b.favourite) - Number(a.favourite)));
    setPlans(p.data as Plan[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const plan = async (outfit_id: string) => {
    if (!isDay(day)) return Alert.alert('Calendar', 'Enter the date as YYYY-MM-DD.');
    const r = await supabase.from('plans').insert({ day, event, outfit_id });
    fail(r.error);
    load();
  };

  const worn = async (p: Plan) => {
    if (p.day > today()) return Alert.alert('Calendar', 'That date is still to come.');
    const marked = await supabase.from('plans').update({ worn: true }).eq('id', p.id).eq('worn', false).select();
    if (marked.error) return fail(marked.error);
    if (marked.data.length)
      for (const { wardrobe_items: i } of outfits.find((o) => o.id === p.outfit_id)?.outfit_items ?? []) {
        const r = await supabase.from('wardrobe_items')
          .update({ wear_count: i.wear_count + 1, last_worn: i.last_worn && i.last_worn > p.day ? i.last_worn : p.day }).eq('id', i.id);
        fail(r.error);
      }
    load();
  };

  const remove = async (table: 'plans' | 'outfits', id: string) => {
    fail((await supabase.from(table).delete().eq('id', id)).error);
    load();
  };
  const names = (o?: Outfit) => o?.outfit_items.map((x) => x.wardrobe_items.name).join(', ');

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={s.title}>Calendar</Text>
      {!plans.length && <Text style={s.p}>Nothing planned yet.</Text>}
      {plans.map((p) => {
        const o = outfits.find((x) => x.id === p.outfit_id);
        return (
          <View key={p.id} style={s.block}>
            <Text style={s.h}>{p.day} {p.event}</Text>
            <Text style={s.p}>{o?.title}: {names(o)}</Text>
            {p.worn ? <Text style={s.p}>Worn</Text> : <Pressable onPress={() => worn(p)}><Text style={s.h}>Mark as worn</Text></Pressable>}
            <Pressable onPress={() => remove('plans', p.id)}><Text style={s.p}>Remove</Text></Pressable>
          </View>
        );
      })}
      <Text style={s.title}>Saved outfits</Text>
      <Field label="Date (YYYY-MM-DD)" value={day} onChange={setDay} />
      <Field label="Event" value={event} onChange={setEvent} />
      {!outfits.length && <Text style={s.p}>Save an outfit in the Stylist tab first.</Text>}
      {outfits.map((o) => (
        <View key={o.id} style={s.block}>
          <Text style={s.h}>{o.title}</Text>
          <Text style={s.p}>{names(o)}</Text>
          <Pressable onPress={async () => { fail((await supabase.from('outfits').update({ favourite: !o.favourite }).eq('id', o.id)).error); load(); }}>
            <Text style={s.h}>{o.favourite ? '★ Favourite' : '☆ Add to favourites'}</Text>
          </Pressable>
          <Button title="Plan for this date" onPress={() => plan(o.id)} />
          <Pressable onPress={() => remove('outfits', o.id)}><Text style={s.p}>Delete outfit</Text></Pressable>
        </View>
      ))}
    </ScrollView>
  );
}
