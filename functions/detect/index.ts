import { createClient } from 'npm:@supabase/supabase-js@2';

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const { data } = await client.auth.getUser(token);
  if (!data.user) return reply({ error: 'Please log in again.' }, 401);

  const { image, types } = await req.json();
  if (typeof image !== 'string' || image.length > 4_000_000) return reply({ error: 'Photo is missing or too large.' }, 400);

  const prompt = `List every visible clothing item, shoe, jewellery piece, bag, pair of sunglasses, belt, scarf and hair accessory in this photo. A top and bottom are separate items. A pair of shoes or earrings is one item.
Use only these categories and types: ${JSON.stringify(types)}.
Return a JSON array of {"name": short description, "category": string, "subcategory": string, "colour": string, "pattern": string, "box_2d": [ymin, xmin, ymax, xmax] scaled 0 to 1000}.`;

  const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
    body: JSON.stringify({
      contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: image } }, { text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });
  const out = await res.json();
  if (!res.ok) return reply({ error: out.error?.message ?? 'Gemini request failed.' }, 502);
  try {
    const items = JSON.parse(out.candidates[0].content.parts.map((p: { text?: string }) => p.text ?? '').join(''));
    const valid = items.filter((i: any) =>
      Object.hasOwn(types, i.category) && Array.isArray(i.box_2d) && i.box_2d.length === 4 &&
      i.box_2d.every((n: unknown) => typeof n === 'number' && n >= 0 && n <= 1000) &&
      i.box_2d[2] > i.box_2d[0] && i.box_2d[3] > i.box_2d[1]);
    return reply({
      items: valid.map((i: any) => ({
        name: String(i.name ?? 'New item'),
        category: i.category,
        subcategory: types[i.category].includes(i.subcategory) ? i.subcategory : '',
        colour: String(i.colour ?? ''),
        pattern: String(i.pattern ?? ''),
        box_2d: i.box_2d,
      })),
    });
  } catch {
    return reply({ error: 'Could not read the AI answer. Try again.' }, 502);
  }
});
