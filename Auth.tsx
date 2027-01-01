import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput } from 'react-native';
import { supabase } from './supabase';
import { Button, s } from './ui';

export default function Auth() {
  const [isNew, setNew] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!email.includes('@') || password.length < 6) return setMessage('Enter your email and a password of at least 6 characters.');
    setBusy(true);
    setMessage('');
    const args = { email: email.trim(), password };
    const { data, error } = isNew ? await supabase.auth.signUp(args) : await supabase.auth.signInWithPassword(args);
    setBusy(false);
    if (error) setMessage(error.message);
    else if (!data.session) setMessage('Check your email to confirm your account, then log in.');
  };

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>{isNew ? 'Create your account' : 'Log in'}</Text>
      <TextInput style={s.input} placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
      <TextInput style={s.input} placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
      {message ? <Text style={s.p}>{message}</Text> : null}
      <Button title={busy ? 'Please wait' : isNew ? 'Create account' : 'Log in'} onPress={submit} />
      <Pressable onPress={() => { setNew(!isNew); setMessage(''); }}>
        <Text style={s.p}>{isNew ? 'I already have an account' : 'Create a new account'}</Text>
      </Pressable>
    </ScrollView>
  );
}
