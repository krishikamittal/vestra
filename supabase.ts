import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import type { Profile } from './Onboarding';

export const supabase = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_KEY!,
  { auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } },
);

export async function loadProfile(userId: string): Promise<Profile | null> {
  const [u, st] = await Promise.all([
    supabase.from('user_profiles').select('name,stylist,personality').eq('user_id', userId).maybeSingle(),
    supabase.from('style_profiles').select('styles,fit,likes,dislikes,about,skin_tone,undertone,height,hair,measurements').eq('user_id', userId).maybeSingle(),
  ]);
  if (u.error || st.error) throw u.error ?? st.error;
  if (!u.data) return null;
  return { styles: [], fit: [], likes: '', dislikes: '', about: '', skin_tone: '', undertone: '', height: '', hair: '', measurements: '', ...st.data, ...u.data };
}

export async function saveProfile(userId: string, p: Profile) {
  const { name, stylist, personality, ...style } = p;
  const a = await supabase.from('user_profiles').upsert({ user_id: userId, name, stylist, personality, updated_at: new Date().toISOString() });
  if (a.error) throw a.error;
  const b = await supabase.from('style_profiles').upsert({ user_id: userId, ...style });
  if (b.error) throw b.error;
}
