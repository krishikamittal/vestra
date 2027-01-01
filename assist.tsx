import { AudioQuality, IOSOutputFormat, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';
import { today } from './Calendar';
import { supabase } from './supabase';
import { s } from './ui';

export const oops = (e: unknown) => Alert.alert('Something went wrong', (e as Error).message);

export async function assist(body: { mode: string; text?: string; file?: string; mime?: string }) {
  const { data, error } = await supabase.functions.invoke('assist', { body: { ...body, today: today() } });
  if (error) {
    const detail = await error.context?.json?.().catch(() => null);
    throw new Error(detail?.error ?? detail?.message ?? error.message);
  }
  return data;
}

export async function pickImage() {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (r.canceled) return null;
  const image = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 1024 }).renderAsync();
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true })).base64!;
}

// 16 kHz mono WAV on iPhone
const wav = {
  ...RecordingPresets.HIGH_QUALITY,
  extension: '.wav', sampleRate: 16000, numberOfChannels: 1, bitRate: 256000,
  ios: { outputFormat: IOSOutputFormat.LINEARPCM, audioQuality: AudioQuality.HIGH, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
};

export function Mic({ onText }: { onText: (t: string) => void }) {
  const recorder = useAudioRecorder(wav);
  const [state, setState] = useState<'idle' | 'recording' | 'working'>('idle');

  const [started, setStarted] = useState(0);
  const live = useAudioRecorderState(recorder, 500);

  const press = async () => {
    try {
      if (state === 'idle') {
        if (!(await requestRecordingPermissionsAsync()).granted) throw new Error('Allow the microphone for Expo Go in iPhone Settings.');
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setStarted(Date.now());
        return setState('recording');
      }
      setState('working');
      const seconds = (Date.now() - started) / 1000;
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (seconds < 1) throw new Error('Recording was too short. Tap Speak, talk, then tap Stop.');
      const blob = await (await fetch(recorder.uri!)).blob();
      const file = await new Promise<string>((ok, no) => {
        const reader = new FileReader();
        reader.onload = () => ok(String(reader.result).split(',')[1]);
        reader.onerror = () => no(new Error('Could not read the recording.'));
        reader.readAsDataURL(blob);
      });
      onText((await assist({ mode: 'transcribe', file, mime: 'audio/wav' })).text ?? '');
    } catch (e) {
      oops(e);
    }
    setState('idle');
  };

  return (
    <Pressable onPress={press} disabled={state === 'working'} style={{ padding: 10 }}>
      <Text style={s.h}>{state === 'idle' ? '🎤 Speak' : state === 'recording' ? `■ Stop (${Math.floor(live.durationMillis / 1000)}s)` : 'Listening…'}</Text>
    </Pressable>
  );
}
