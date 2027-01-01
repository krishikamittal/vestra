import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { today } from './Calendar';
import { supabase } from './supabase';
import { c, s } from './ui';

type Item = { id: string; name: string; image_path: string; last_worn: string | null; created_at: string; url?: string };
type Data = { items: Item[]; plan?: { day: string; event: string; outfits: { title: string } | null }; spent: number; limit: number };
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA');

export default function Home(props: {
  name: string; stylist: string;
  ask: (text: string) => void; go: (to: 'Wardrobe' | 'Calendar' | 'look' | 'tryon' | 'budget') => void;
}) {
  const [d, setD] = useState<Data | null>(null);

  useEffect(() => {
    (async () => {
      const month = today().slice(0, 7);
      const [w, p, e, b] = await Promise.all([
        supabase.from('wardrobe_items').select('id,name,image_path,last_worn,created_at').order('created_at', { ascending: false }),
        supabase.from('plans').select('day,event,outfits(title)').gte('day', today()).eq('worn', false).order('day').limit(1),
        supabase.from('expenses').select('amount_paise').gte('spent_on', `${month}-01`).lte('spent_on', today()),
        supabase.from('budgets').select('amount_paise').eq('month', month).maybeSingle(),
      ]);
      const error = w.error ?? p.error ?? e.error ?? b.error;
      if (error) throw error;
      const items = w.data as Item[];
      if (items.length) {
        const urls = await supabase.storage.from('wardrobe').createSignedUrls(items.map((i) => i.image_path), 3600);
        if (urls.error) throw urls.error;
        items.forEach((i, n) => (i.url = urls.data[n].signedUrl ?? undefined));
      }
      setD({ items, plan: p.data![0] as unknown as Data['plan'], spent: e.data!.reduce((t, x) => t + x.amount_paise, 0), limit: b.data?.amount_paise ?? 0 });
    })().catch((e) => Alert.alert('Could not load home', e.message));
  }, []);

  const forgotten = d?.items.filter((i) => (i.last_worn ? i.last_worn < daysAgo(60) : i.created_at.slice(0, 10) < daysAgo(14))).slice(0, 6) ?? [];
  const money = (p: number) => `₹${(Math.abs(p) / 100).toLocaleString('en-IN')}`;

  const strip = (items: Item[], press: (i: Item) => void) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
      {items.map((i) => (
        <Pressable key={i.id} onPress={() => press(i)} style={{ width: 110 }}>
          <Image source={{ uri: i.url }} style={{ width: 110, height: 145, borderRadius: 4, backgroundColor: c.sand }} />
          <Text style={{ fontSize: 12, color: c.soft }} numberOfLines={1}>{i.name}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
  const card = (title: string, body: string, press: () => void) => (
    <Pressable onPress={press} style={s.block} accessibilityRole="button">
      <Text style={s.h}>{title}</Text>
      <Text style={s.p}>{body}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={s.page}>
      <View style={{ borderBottomWidth: 1, borderColor: c.ink, paddingBottom: 14 }}>
        <Text style={{ fontSize: 11, letterSpacing: 2.5, color: c.soft, textTransform: 'uppercase' }}>
          {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        </Text>
        <Text style={s.title}>Hello, {props.name}</Text>
      </View>
      <Pressable onPress={() => props.ask(`What should I wear today, ${today()}?`)} style={{ backgroundColor: c.green, padding: 28, borderRadius: 2 }}>
        <Text style={{ color: c.bg, fontFamily: 'Didot', fontSize: 30, lineHeight: 38 }}>What should I wear today?</Text>
        <Text style={{ color: c.bg, marginTop: 6 }}>Ask {props.stylist || 'your stylist'}</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([['Find my look', 'look'], ['Try on', 'tryon'], ['Budget', 'budget']] as const).map(([label, to]) => (
          <Pressable key={to} onPress={() => props.go(to)} style={[s.chip, { flex: 1, alignItems: 'center' }]}>
            <Text style={{ color: c.ink }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {d && (
        <>
          {card(d.plan ? `${d.plan.day === today() ? 'Today' : d.plan.day}: ${d.plan.event || 'Planned outfit'}` : 'No outfit planned',
            d.plan?.outfits?.title ?? 'Plan one in the calendar.', () => props.go('Calendar'))}
          {card('This month', d.limit ? `${money(d.limit - d.spent)} ${d.spent > d.limit ? 'over budget' : 'left'} of ${money(d.limit)}` : `${money(d.spent)} spent. Set a budget.`, () => props.go('budget'))}
          <Text style={s.h}>Recently added · {d.items.length} in wardrobe</Text>
          {d.items.length ? strip(d.items.slice(0, 6), () => props.go('Wardrobe')) : card('Your wardrobe is empty', 'Add your first clothes.', () => props.go('Wardrobe'))}
          {!!forgotten.length && (
            <>
              <Text style={s.h}>Haven’t worn lately</Text>
              <Text style={s.p}>Tap one to get outfits with it.</Text>
              {strip(forgotten, (i) => props.ask(`Give me three outfits using my "${i.name}".`))}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}
