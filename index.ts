import { createClient } from 'npm:@supabase/supabase-js@2';
import { Client, handle_file } from 'npm:@gradio/client@2.9.0';

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const auth = req.headers.get('Authorization') ?? '';
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data } = await db.auth.getUser(auth.replace('Bearer ', ''));
  if (!data.user) return reply({ error: 'Please log in again.' }, 401);
  try {
    const { personPath, itemId, productPath, category, photoType, again } = await req.json();
    if (!['tops', 'bottoms', 'one-pieces'].includes(category) || !['flat-lay', 'model'].includes(photoType))
      return reply({ error: 'Invalid garment choice.' }, 400);
    let garmentPath = productPath;
    if (!garmentPath) {
      const item = await db.from('wardrobe_items').select('image_path').eq('id', itemId).single();
      if (item.error) return reply({ error: 'Item not found.' }, 404);
      garmentPath = item.data.image_path;
    }

    const files = db.storage.from('wardrobe');
    const key = await crypto.subtle.digest('SHA-256', new TextEncoder().encode([personPath, garmentPath, category, photoType].join('|')));
    const path = `${data.user.id}/tryon/${[...new Uint8Array(key)].map((b) => b.toString(16).padStart(2, '0')).join('')}.png`;
    if (!again) {
      const cached = await files.createSignedUrl(path, 3600);
      if (cached.data) return reply({ path, url: cached.data.signedUrl });
    }

    const [person, garment] = await Promise.all([files.download(personPath), files.download(garmentPath)]);
    if (person.error || garment.error) return reply({ error: 'Could not read the photos.' }, 400);

    const token = Deno.env.get('HF_TOKEN') as `hf_${string}`;
    const app = await Client.connect('fashn-ai/fashn-vton-1.5', { token });
    const result: any = await app.predict('/try_on', {
      person_image: handle_file(person.data),
      garment_image: handle_file(garment.data),
      category,
      garment_photo_type: photoType,
    });
    const output = result.data?.[0];
    const url = output?.url ?? output?.[0]?.image?.url;
    if (!url) return reply({ error: 'The try-on service returned no image.' }, 502);
    const image = await (await fetch(url)).blob();
    const saved = await files.upload(path, image, { contentType: image.type || 'image/png', upsert: true });
    if (saved.error) return reply({ error: saved.error.message }, 500);
    const signed = await files.createSignedUrl(path, 3600);
    if (signed.error) return reply({ error: signed.error.message }, 500);
    return reply({ path, url: signed.data.signedUrl });
  } catch (e) {
    return reply({ error: (e as Error).message ?? 'Try-on failed. The free demo may be busy or out of quota.' }, 502);
  }
});
