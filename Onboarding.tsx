import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Button, Chips, Field, s } from './ui';

export type Profile = {
  name: string; stylist: string; personality: string; styles: string[]; fit: string[];
  likes: string; dislikes: string; about: string;
  skin_tone: string; undertone: string; height: string; hair: string; measurements: string;
};

const empty: Profile = { name: '', stylist: '', personality: 'Friendly', styles: [], fit: [], likes: '', dislikes: '', about: '', skin_tone: '', undertone: '', height: '', hair: '', measurements: '' };
const styles = ['Minimalist', 'Casual', 'Formal', 'Streetwear', 'Traditional Indian', 'Western', 'Indo-western', 'Vintage', 'Old money', 'Sporty', 'Experimental'];
const personalities = ['Friendly', 'Professional', 'Playful', 'Honest and opinionated', 'Minimal and straightforward'];
const fits = ['Fitted', 'Regular', 'Relaxed', 'Oversized'];

const toggle = (list: string[], o: string) => (list.includes(o) ? list.filter((x) => x !== o) : [...list, o]);

export default function Onboarding(props: { initial: Profile | null; onSave: (p: Profile) => void }) {
  const [p, setP] = useState<Profile>({ ...empty, ...props.initial });
  const [error, setError] = useState('');
  const set = (patch: Partial<Profile>) => setP((old) => ({ ...old, ...patch }));

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={s.title}>Tell your stylist about you</Text>
      <Field label="Your name" value={p.name} onChange={(name) => set({ name })} />
      <Field label="Name your stylist" value={p.stylist} onChange={(stylist) => set({ stylist })} />
      <Chips label="Stylist personality" options={personalities} selected={[p.personality]} onPress={(personality) => set({ personality })} />
      <Chips label="Styles you wear" options={styles} selected={p.styles} onPress={(o) => set({ styles: toggle(p.styles, o) })} />
      <Chips label="Preferred fits" options={fits} selected={p.fit} onPress={(o) => set({ fit: toggle(p.fit, o) })} />
      <Field label="Favourite colours" value={p.likes} onChange={(likes) => set({ likes })} />
      <Field label="Colours you avoid" value={p.dislikes} onChange={(dislikes) => set({ dislikes })} />
      <Field label="Your style in your own words" value={p.about} onChange={(about) => set({ about })} />
      <Chips label="Skin tone (optional)" options={['Fair', 'Light', 'Medium', 'Tan', 'Deep']} selected={[p.skin_tone]} onPress={(skin_tone) => set({ skin_tone })} />
      <Chips label="Undertone (optional)" options={['Warm', 'Cool', 'Neutral', 'Not sure']} selected={[p.undertone]} onPress={(undertone) => set({ undertone })} />
      <Field label="Height (optional)" value={p.height} onChange={(height) => set({ height })} />
      <Field label="Hair colour and style (optional)" value={p.hair} onChange={(hair) => set({ hair })} />
      <Field label="Body measurements (optional)" value={p.measurements} onChange={(measurements) => set({ measurements })} />
      {error ? <Text style={[s.p, { color: '#9B2C2C' }]}>{error}</Text> : null}
      <Button title="Save profile" onPress={() => (p.name.trim() ? props.onSave(p) : setError('Enter your name to continue.'))} />
    </ScrollView>
  );
}
