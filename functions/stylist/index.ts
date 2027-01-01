import { createClient } from 'npm:@supabase/supabase-js@2';

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const auth = req.headers.get('Authorization') ?? '';
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data } = await db.auth.getUser(auth.replace('Bearer ', ''));
  if (!data.user) return reply({ error: 'Please log in again.' }, 401);
  const { message, today, weather } = await req.json();
  if (typeof message !== 'string' || !message.trim() || message.length > 1500) return reply({ error: 'Type a shorter message.' }, 400);

  const [items, me, style, past] = await Promise.all([
    db.from('wardrobe_items').select('id,name,category,subcategory,colour,pattern,style,occasion,favourite,wear_count,last_worn').limit(300),
    db.from('user_profiles').select('name,stylist,personality').maybeSingle(),
    db.from('style_profiles').select('styles,fit,likes,dislikes,about,skin_tone,undertone,height,hair,measurements').maybeSingle(),
    db.from('stylist_messages').select('role,body,outfits').order('id', { ascending: false }).limit(8),
  ]);
  const failed = items.error ?? me.error ?? style.error ?? past.error;
  if (failed) return reply({ error: failed.message }, 500);
  if (!items.data!.length) return reply({ error: 'Add some clothes to your wardrobe first.' }, 400);

  const month = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7);
  const [budget, spending] = await Promise.all([
    db.from('budgets').select('amount_paise').eq('month', month).maybeSingle(),
    db.from('expenses').select('amount_paise').gte('spent_on', `${month}-01`),
  ]);
  if (budget.error || spending.error) return reply({ error: (budget.error ?? spending.error)!.message }, 500);
  const money = budget.data
    ? `Remaining fashion budget this month: INR ${(budget.data.amount_paise - spending.data!.reduce((t, x) => t + x.amount_paise, 0)) / 100}.`
    : 'No monthly budget is set.';

  const system = `You are a personal fashion stylist for all genders, skilled in western, Indian, ethnic and Indo-western dressing.
Your name: ${me.data?.stylist || 'Stylist'}. Personality: ${me.data?.personality || 'Friendly'}.
Today is ${today}. User: ${JSON.stringify({ ...me.data, ...style.data })}
Wardrobe: ${JSON.stringify(items.data)}
Where skin tone, undertone or height are given, use them for colour, makeup and silhouette choices.
Weather: ${String(weather || 'unknown').slice(0, 800)}. Dress for it when known.
${money} If the user wants to buy something, quote this figure as given, warn if a price they mention is higher, and point out similar items they already own.
Rules: use only item ids from the wardrobe. Never claim the user owns anything else. If something needed is missing, say so in reply.
Build complete looks (clothes, footwear, and only the jewellery, bag and accessories that suit), with a makeup suggestion.
For a new outfit request give up to 3 looks with direction "Safe", "Experimental" and "Statement", only if they really differ.
If the user asks to change one thing, return one look that keeps every other item from the earlier look.
Answer JSON only: {"reply": string, "outfits": [{"title": string, "direction": string, "item_ids": string[], "makeup": string}]}.`;
  const history = past.data!.reverse().map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.role === 'user' ? m.body : JSON.stringify({ reply: m.body, outfits: m.outfits }) }],
  }));

  const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: system }] },
      contents: [...history, { role: 'user', parts: [{ text: message }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });
  const out = await res.json();
  if (!res.ok) return reply({ error: out.error?.message ?? 'Gemini request failed.' }, 502);

  let answer;
  try {
    const raw = JSON.parse(out.candidates[0].content.parts.map((p: { text?: string }) => p.text ?? '').join(''));
    const owned = new Set(items.data!.map((i) => i.id));
    answer = {
      body: String(raw.reply ?? ''),
      outfits: (raw.outfits ?? []).slice(0, 3).map((o: any) => ({
        title: String(o.title ?? 'Outfit'), direction: String(o.direction ?? ''), makeup: String(o.makeup ?? ''),
        item_ids: [...new Set<string>(o.item_ids ?? [])].filter((id) => owned.has(id)),
      })).filter((o: { item_ids: string[] }) => o.item_ids.length),
    };
  } catch {
    return reply({ error: 'Could not read the AI answer. Try again.' }, 502);
  }
  const saved = await db.from('stylist_messages').insert([{ role: 'user', body: message, outfits: [] }, { role: 'stylist', ...answer }]);
  if (saved.error) return reply({ error: saved.error.message }, 500);
  return reply(answer);
});
