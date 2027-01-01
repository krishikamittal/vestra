import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { assist, Mic, oops, pickImage } from './assist';
import { isDay, today } from './Calendar';
import { supabase } from './supabase';
import { Button, c, Chips, Field, s } from './ui';

type Expense = { id: string; spent_on: string; name: string; category: string; amount_paise: number };
const categories = ['Clothing', 'Footwear', 'Jewellery', 'Bags', 'Accessories', 'Makeup', 'Nails', 'Other'];
const rupees = (p: number) => `₹${(p / 100).toLocaleString('en-IN')}`;
const fail = (e: { message: string }) => Alert.alert('Budget', e.message);

export default function Budget({ onBack }: { onBack: () => void }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [limits, setLimits] = useState<{ month: string; amount_paise: number }[]>([]);
  const [scope, setScope] = useState('Month');
  const shift = (by: number) => {
    const [y, m] = month.split('-').map(Number);
    setMonth(new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7));
  };
  const [all, setAll] = useState<Expense[]>([]);
  const [limitText, setLimitText] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [category, setCategory] = useState('Clothing');

  const load = useCallback(async () => {
    const e = await supabase.from('expenses').select('*').order('spent_on', { ascending: false });
    const b = await supabase.from('budgets').select('month,amount_paise');
    if (e.error || b.error) return fail((e.error ?? b.error)!);
    setAll(e.data as Expense[]);
    setLimits(b.data!);
  }, []);
  useEffect(() => { load(); }, [load]);

  const setBudget = async () => {
    const n = Number(limitText);
    if (!limitText.trim() || !(n >= 0)) return Alert.alert('Budget', 'Enter a number.');
    const r = await supabase.from('budgets').upsert({ month: scope === 'Month' ? month : scope === 'Year' ? month.slice(0, 4) : `${month}:${scope}`, amount_paise: Math.round(n * 100) });
    if (r.error) return fail(r.error);
    setLimitText('');
    load();
  };

  const add = () => {
    const amount_paise = Math.round(Number(amount) * 100);
    if (!name.trim() || !(amount_paise > 0) || !isDay(date)) return Alert.alert('Budget', 'Enter a name, an amount and a date as YYYY-MM-DD.');
    const insert = async () => {
      const r = await supabase.from('expenses').insert({ name, amount_paise, category, spent_on: date });
      if (r.error) return fail(r.error);
      setName('');
      setAmount('');
      load();
    };
    if (all.some((x) => x.spent_on === date && x.amount_paise === amount_paise))
      Alert.alert('Possible duplicate', 'A purchase with this date and amount exists.', [{ text: 'Cancel' }, { text: 'Add anyway', onPress: insert }]);
    else insert();
  };

  const [heard, setHeard] = useState('');
  const extract = async (receipt: boolean) => {
    try {
      const file = receipt ? await pickImage() : null;
      if (receipt ? !file : !heard.trim()) return;
      const data = await assist(file ? { mode: 'expense', file, mime: 'image/jpeg' } : { mode: 'expense', text: heard });
      const rows = (data.items ?? [])
        .map((x: any) => ({ name: String(x.name), category: categories.includes(x.category) ? x.category : 'Other', amount_paise: Math.round(Number(x.amount) * 100), spent_on: String(x.date) }))
        .filter((x: any) => x.amount_paise > 0 && isDay(x.spent_on));
      if (!rows.length) return Alert.alert('Budget', 'No purchases found.');
      const repeat = rows.some((r: any) => all.some((x) => x.spent_on === r.spent_on && x.amount_paise === r.amount_paise));
      const list = rows.map((r: any) => `${r.spent_on} ${r.name}: ${rupees(r.amount_paise)}`).join('\n');
      Alert.alert(repeat ? 'Save? Some may already be recorded' : 'Save these?', list, [
        { text: 'Cancel' },
        { text: 'Save', onPress: async () => {
          const r = await supabase.from('expenses').insert(rows);
          if (r.error) return fail(r.error);
          setHeard('');
          load();
        } },
      ]);
    } catch (e) {
      oops(e);
    }
  };
  const mine = all.filter((x) => x.spent_on.startsWith(month));
  const sum = (l: Expense[]) => l.reduce((t, x) => t + x.amount_paise, 0);
  const spent = sum(mine);
  const limitFor = (key: string) => limits.find((l) => l.month === key)?.amount_paise ?? 0;
  const limit = limitFor(month);
  const year = month.slice(0, 4);
  const yearSpent = sum(all.filter((x) => x.spent_on.startsWith(year)));
  const before = new Date(Date.UTC(Number(year), Number(month.slice(5)) - 2, 1)).toISOString().slice(0, 7);
  const previous = sum(all.filter((x) => x.spent_on.startsWith(before)));
  const top = [...mine].sort((a, b) => b.amount_paise - a.amount_paise)[0];

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Pressable onPress={onBack}><Text style={s.p}>Back</Text></Pressable>
      <Text style={s.title}>Fashion budget</Text>
      <View style={s.block}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Pressable onPress={() => shift(-1)}><Text style={s.h}>‹ Earlier</Text></Pressable>
          <Text style={s.h}>{month}</Text>
          <Pressable onPress={() => shift(1)}><Text style={s.h}>Later ›</Text></Pressable>
        </View>
        <Text style={s.h}>Spent: {rupees(spent)}</Text>
        <Text style={s.p}>{mine.length} purchases{top ? `, highest ${top.name} (${rupees(top.amount_paise)})` : ''}</Text>
        <Text style={s.p}>{spent === previous ? 'Same as' : `${rupees(Math.abs(spent - previous))} ${spent > previous ? 'more' : 'less'} than`} the month before</Text>
        <Text style={s.p}>{year}: {rupees(yearSpent)} spent{limitFor(year) ? ` of ${rupees(limitFor(year))}` : ''}</Text>
        {categories.filter((k) => limitFor(`${month}:${k}`)).map((k) => {
          const used = sum(mine.filter((x) => x.category === k));
          const max = limitFor(`${month}:${k}`);
          return <Text key={k} style={[s.p, used > max && { color: '#9B2C2C' }]}>{k} limit: {rupees(used)} of {rupees(max)}</Text>;
        })}
        {limit > 0 && (
          <Text style={[s.p, spent > limit && { color: '#9B2C2C' }]}>
            Budget {rupees(limit)} · {Math.round((spent / limit) * 100)}% used · {spent > limit ? `${rupees(spent - limit)} over` : `${rupees(limit - spent)} left`}
          </Text>
        )}
        {categories.map((k) => {
          const t = sum(mine.filter((x) => x.category === k));
          return t ? (
            <View key={k}>
              <Text style={s.p}>{k}: {rupees(t)}</Text>
              <View style={{ height: 6, width: `${(t / spent) * 100}%`, backgroundColor: c.green }} />
            </View>
          ) : null;
        })}
      </View>
      <Chips label="Set a budget for" options={['Month', 'Year', ...categories]} selected={[scope]} onPress={setScope} />
      <Field label="Budget in rupees" value={limitText} onChange={setLimitText} />
      <Button title="Set budget" onPress={setBudget} />
      <Field label="Say or type what you bought" value={heard} onChange={setHeard} />
      <Mic onText={setHeard} />
      <Button title="Read purchases" onPress={() => extract(false)} />
      <Button title="Scan a receipt photo" onPress={() => extract(true)} />
      <Field label="Item bought" value={name} onChange={setName} />
      <Field label="Amount in rupees" value={amount} onChange={setAmount} />
      <Field label="Date (YYYY-MM-DD)" value={date} onChange={setDate} />
      <Chips label="Category" options={categories} selected={[category]} onPress={setCategory} />
      <Button title="Add purchase" onPress={add} />
      {mine.map((x) => (
        <View key={x.id}>
          <Text style={s.h}>{x.name}: {rupees(x.amount_paise)}</Text>
          <Pressable onPress={async () => { const r = await supabase.from('expenses').delete().eq('id', x.id); if (r.error) fail(r.error); load(); }}>
            <Text style={s.p}>{x.spent_on} · {x.category} · Delete</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}
