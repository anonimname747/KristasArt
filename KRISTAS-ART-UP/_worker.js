const MAX_IMAGE = 1_500_000;
const MAX_BODY = 2 * MAX_IMAGE + 16_384;
const MAX_BOOKLET = 32 * 1024 * 1024;
const BOOKLET_KEY = 'booklet.pdf';
const ORIGINAL_BOOKLET = '/assets/Diptych_Booklet.pdf';
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const ORIGINAL = /^original-[1-7]$/;
const enc = new TextEncoder();
const json = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});
const fail = (error, status) => json({error}, status);

async function authorized(request, secret) {
  const credential = request.headers.get('Authorization') || '';
  if (!/^Bearer [a-fA-F0-9]{64}$/.test(credential)) return false;
  const [a, b] = await Promise.all([credential.slice(7), secret].map(
    value => crypto.subtle.digest('SHA-256', enc.encode(value))
  ));
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

async function boundedBody(request, limit) {
  if (Number(request.headers.get('Content-Length')) > limit || !request.body) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new Blob(chunks);
}

async function safeForm(request) {
  if (!request.headers.get('Content-Type')?.startsWith('multipart/form-data;')) return null;
  const body = await boundedBody(request, MAX_BODY);
  if (!body) return null;
  return new Response(body, {headers: {'Content-Type': request.headers.get('Content-Type')}})
    .formData().catch(() => null);
}

async function bookletStatus(env) {
  const object = await env.BOOKLET_FILES?.head(BOOKLET_KEY);
  const state = !object ? 'original' : object.customMetadata?.removed === '1' ? 'missing' : 'uploaded';
  return {state, name: object?.customMetadata?.name || 'Diptych_Booklet.pdf'};
}

async function serveBooklet(request, env) {
  const method = request.method;
  const object = method === 'HEAD'
    ? await env.BOOKLET_FILES?.head(BOOKLET_KEY)
    : await env.BOOKLET_FILES?.get(BOOKLET_KEY);
  if (object?.customMetadata?.removed === '1') return fail('Буклет удалён.', 404);
  if (!object) {
    const url = new URL(ORIGINAL_BOOKLET, request.url);
    const asset = await env.ASSETS.fetch(new Request(url, {method}));
    if (!asset.ok) return fail('Буклет не найден.', 404);
    const headers = new Headers({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="Diptych_Booklet.pdf"',
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
    });
    const size = asset.headers.get('Content-Length');
    if (size) headers.set('Content-Length', size);
    return new Response(method === 'HEAD' ? null : asset.body, {headers});
  }
  return new Response(method === 'HEAD' ? null : object.body, {headers: {
    'Content-Type': 'application/pdf', 'Content-Length': String(object.size),
    'Content-Disposition': 'inline; filename="Booklet.pdf"',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
  }});
}

async function manageBooklet(request, env) {
  const bucket = env.BOOKLET_FILES;
  if (request.method === 'GET') return json({...await bookletStatus(env), configured: Boolean(bucket)});
  if (!bucket) return fail('Подключите хранилище BOOKLET_FILES в Cloudflare.', 503);
  if (request.method === 'DELETE') {
    await bucket.put(BOOKLET_KEY, '', {customMetadata: {removed: '1'}});
    return json({state: 'missing', configured: true});
  }
  if (request.method !== 'PUT') return fail('Метод не поддерживается.', 405);
  if (request.headers.get('Content-Type') !== 'application/pdf') return fail('Выберите PDF-файл.', 415);
  const body = await boundedBody(request, MAX_BOOKLET);
  if (!body) return fail('Размер PDF должен быть не больше 32 МиБ.', 413);
  const signature = await body.slice(0, 5).text();
  const trailer = await body.slice(-2048).text();
  if (signature !== '%PDF-' || !/%%EOF\s*$/.test(trailer)) return fail('Этот файл не похож на корректный PDF.', 400);
  let name = 'Booklet.pdf';
  try { name = decodeURIComponent(request.headers.get('X-Booklet-Name') || name).trim().slice(0, 160) || name; } catch {}
  await bucket.put(BOOKLET_KEY, body, {
    httpMetadata: {contentType: 'application/pdf'},
    customMetadata: {name}
  });
  return json({state: 'uploaded', name, configured: true});
}

async function readImage(file) {
  if (!(file instanceof File) || !file.size || file.size > MAX_IMAGE) return null;
  const content = await file.arrayBuffer();
  const b = new Uint8Array(content);
  const equals = (offset, bytes) => bytes.every((value, i) => value === b[offset + i]);
  let mime;
  if (equals(0, [255, 216, 255])) mime = 'image/jpeg';
  if (equals(0, [137, 80, 78, 71, 13, 10, 26, 10])) mime = 'image/png';
  if (equals(0, [82, 73, 70, 70]) && equals(8, [87, 69, 66, 80])) mime = 'image/webp';
  return mime ? {mime, content} : null;
}

async function catalog(db) {
  const [hidden, works] = await db.batch([
    db.prepare('SELECT id FROM hidden_artwork'),
    db.prepare(`SELECT a.id, a.name, a.description_en, a.description_ru,
      EXISTS(SELECT 1 FROM artwork_image i WHERE i.work_id = a.id AND i.kind = 'room') AS has_room
      FROM artwork a LEFT JOIN hidden_artwork h ON h.id = a.id WHERE h.id IS NULL
      ORDER BY a.created_at, a.id`)
  ]);
  return json({hidden: hidden.results.map(row => row.id), works: works.results});
}

async function addArtwork(request, db) {
  const form = await safeForm(request);
  if (!form) return fail('Некорректная форма или превышен лимит загрузки.', 400);
  const field = key => String(form.get(key) ?? '').trim();
  const id = field('id');
  const name = field('name');
  const en = field('description_en');
  const ru = field('description_ru');
  if (!UUID.test(id) || !name || name.length > 120 || en.length > 1200 || ru.length > 1200) {
    return fail('Проверьте название и длину описаний.', 400);
  }
  const art = await readImage(form.get('art'));
  const roomFile = form.get('room');
  const room = roomFile?.size ? await readImage(roomFile) : null;
  if (!art || (roomFile?.size && !room)) {
    return fail('Выберите JPEG, PNG или WebP размером до 1,5 МБ на изображение.', 400);
  }
  const statement = (kind, file) => db.prepare(
    'INSERT OR IGNORE INTO artwork_image (work_id, kind, mime, content) VALUES (?, ?, ?, ?)'
  ).bind(id, kind, file.mime, file.content);
  const existing = await db.prepare('SELECT id FROM artwork WHERE id = ?').bind(id).first();
  if (existing) return json({id});
  await db.batch([
    db.prepare('INSERT INTO artwork (id, name, description_en, description_ru) VALUES (?, ?, ?, ?)').bind(id, name, en, ru),
    statement('art', art),
    ...(room ? [statement('room', room)] : [])
  ]);
  return json({id}, 201);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    if (!path.startsWith('/api/') && path !== ORIGINAL_BOOKLET) return env.ASSETS.fetch(request);
    try {
      if (path === '/api/booklet/status' && method === 'GET') {
        return json({available: (await bookletStatus(env)).state !== 'missing'});
      }
      if (path === '/api/booklet' || path === ORIGINAL_BOOKLET) {
        if (method === 'HEAD' || method === 'GET') return await serveBooklet(request, env);
        return fail('Метод не поддерживается.', 405);
      }
      if (path.startsWith('/api/admin/')) {
        if (!/^[a-fA-F0-9]{64}$/.test(env.ADMIN_TOKEN ?? '')) {
          return fail('Настройте секрет ADMIN_TOKEN.', 503);
        }
        if (!await authorized(request, env.ADMIN_TOKEN)) return fail('Неверный ключ доступа.', 401);
        if (method !== 'GET' && request.headers.get('Origin') !== url.origin) {
          return fail('Запрос отклонён.', 403);
        }
        if (path === '/api/admin/booklet') return await manageBooklet(request, env);
      }
      if (!env.CATALOG_DB) return fail('Подключите базу данных CATALOG_DB.', 503);
      const db = env.CATALOG_DB;
      if (path === '/api/catalog' && method === 'GET') return await catalog(db);
      const media = /^\/api\/media\/([a-f0-9-]+)\/(art|room)$/.exec(path);
      if (media && UUID.test(media[1]) && method === 'GET') {
        const row = await db.prepare(`SELECT i.mime, i.content FROM artwork_image i
          LEFT JOIN hidden_artwork h ON h.id = i.work_id
          WHERE i.work_id = ? AND i.kind = ? AND h.id IS NULL`).bind(media[1], media[2]).first();
        return row ? new Response(new Uint8Array(row.content), {headers: {
          'Content-Type': row.mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
        }}) : fail('Изображение не найдено.', 404);
      }

      if (!path.startsWith('/api/admin/')) return fail('Страница не найдена.', 404);
      if (path === '/api/admin/catalog') {
        if (method === 'GET') return await catalog(db);
        if (method === 'POST') return await addArtwork(request, db);
      }
      const removed = /^\/api\/admin\/catalog\/([a-z0-9-]+)$/.exec(path);
      if (removed && method === 'DELETE') {
        const id = removed[1];
        const exists = ORIGINAL.test(id) || (UUID.test(id) &&
          await db.prepare('SELECT id FROM artwork WHERE id = ?').bind(id).first());
        if (!exists) return fail('Картина не найдена.', 404);
        await db.prepare('INSERT OR IGNORE INTO hidden_artwork (id) VALUES (?)').bind(id).run();
        return json({id});
      }
      return fail('Страница не найдена.', 404);
    } catch (error) {
      console.error('Catalog request failed', method, path, error);
      return fail('Не удалось выполнить операцию. Проверьте подключение и схему базы данных.', 503);
    }
  }
};
