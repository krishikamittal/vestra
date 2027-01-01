import { createClient } from 'npm:@supabase/supabase-js@2';

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const prompts: Record<string, string> = {
  transcribe: 'Transcribe the speech exactly, in the language spoken. Return JSON {"text": string}.',
  look: 'The user wants to find this fashion item or aesthetic. Return JSON {"summary": one sentence of its attributes (type, colour, neckline, sleeves, fabric, pattern, silhouette), "query": a short shopping search of at most 8 words, including any price limit, "advice": one or two sentences on which colours or cuts of this item would suit the shopper profile, if one is given}. Never name specific products or claim what a shop stocks.',
  expense: 'Extract fashion purchases from this sentence or receipt. Never guess a price. Return JSON {"items": [{"name": string, "category": one of Clothing, Footwear, Jewellery, Bags, Accessories, Makeup, Nails, Other, "amount": number in rupees, "date": YYYY-MM-DD}]}.',
};

Deno.serve(async (req) => {
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const { data } = await client.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '');
  if (!data.user) return reply({ error: 'Please log in again.' }, 401);
  const { mode, text, file, mime, today } = await req.json();
  if (!prompts[mode] || (!text && !file) || String(file ?? '').length > 6_000_000) return reply({ error: 'Nothing to read, or the file is too large.' }, 400);
  const parts: unknown[] = [{ text: `${prompts[mode]}\nToday is ${today}. Use it if no date is given.` }];
  if (file) parts.push({ inline_data: { mime_type: mime, data: file } });
  if (text) parts.push({ text: String(text).slice(0, 2000) });
  const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
    body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: 'application/json' } }),
  });
  const out = await res.json();
  if (!res.ok) return reply({ error: out.error?.message ?? 'Gemini request failed.' }, 502);
  try {
    return reply(JSON.parse(out.candidates[0].content.parts.map((p: { text?: string }) => p.text ?? '').join('')));
  } catch {
    return reply({ error: 'Could not read the AI answer. Try again.' }, 502);
  }
});
