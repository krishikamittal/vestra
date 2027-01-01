import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Auth from './src/Auth';
import Onboarding, { Profile } from './src/Onboarding';
import { loadProfile, saveProfile, supabase } from './src/supabase';
import { Button, c, s } from './src/ui';
import Wardrobe from './src/Wardrobe';
import Stylist from './src/Stylist';
import TryOn from './src/TryOn';
import Budget from './src/Budget';
import Look from './src/Look';
import Home from './src/Home';
import Calendar from './src/Calendar';

const tabs = ['Home', 'Wardrobe', 'Stylist', 'Calendar', 'Profile'] as const;
type Tab = (typeof tabs)[number];

export default function App() {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<Tab>('Home');

  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [tryOn, setTryOn] = useState(false);
  const [budget, setBudget] = useState(false);
  const [look, setLook] = useState(false);
  const [draft, setDraft] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUserId(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setProfile(null);
    setTab('Home');
    setTryOn(false);
    setBudget(false);
    setLook(false);
    setDraft('');
    setFailed(false);
    if (userId === undefined) return;
    if (!userId) return setReady(true);
    setReady(false);
    let live = true;
    loadProfile(userId)
      .then((p) => live && setProfile(p))
      .catch(() => live && setFailed(true))
      .finally(() => live && setReady(true));
    return () => { live = false; };
  }, [userId, attempt]);

  const save = async (p: Profile) => {
    try {
      await saveProfile(userId!, p);
      setProfile(p);
      setTab('Home');
    } catch (e) {
      Alert.alert('Could not save', (e as { message?: string }).message ?? 'Try again.');
    }
  };

  const body = () => {
    if (!userId) return <Auth />;
    if (failed)
      return (
        <View style={s.page}>
          <Text style={s.p}>Could not load your profile. Check your internet and that schema.sql has been run.</Text>
          <Button title="Try again" onPress={() => setAttempt(attempt + 1)} />
          <Button title="Log out" onPress={() => supabase.auth.signOut()} />
        </View>
      );
    if (!profile || tab === 'Profile')
      return (
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1 }}><Onboarding initial={profile} onSave={save} /></View>
          <Pressable style={{ padding: 14, alignItems: 'center' }} onPress={() => supabase.auth.signOut()}>
            <Text style={s.p}>Log out</Text>
          </Pressable>
        </View>
      );
    if (tab === 'Home' && tryOn) return <TryOn userId={userId} onBack={() => setTryOn(false)} />;
    if (tab === 'Home' && look) return <Look onBack={() => setLook(false)} />;
    if (tab === 'Home' && budget) return <Budget onBack={() => setBudget(false)} />;
    if (tab === 'Home')
      return (
        <Home name={profile.name} stylist={profile.stylist}
          ask={(text) => { setDraft(text); setTab('Stylist'); }}
          go={(to) => (to === 'look' ? setLook(true) : to === 'tryon' ? setTryOn(true) : to === 'budget' ? setBudget(true) : setTab(to))} />
      );
    if (tab === 'Wardrobe') return <Wardrobe userId={userId} />;
    if (tab === 'Stylist') return <Stylist draft={draft} />;
    return <Calendar />;
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style="dark" />
        {!ready ? <ActivityIndicator style={{ flex: 1 }} /> : <View style={{ flex: 1 }}>{body()}</View>}
        {ready && profile && (
          <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: c.line }}>
            {tabs.map((t) => (
              <Pressable key={t} style={{ flex: 1, alignItems: 'center', paddingVertical: 16, borderTopWidth: 2, marginTop: -1, borderColor: t === tab ? c.ink : 'transparent' }} onPress={() => { setDraft(''); setTab(t); }}
                accessibilityRole="tab" accessibilityState={{ selected: t === tab }}>
                <Text style={{ fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: t === tab ? c.ink : c.soft }}>{t}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
