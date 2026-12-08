// Deletes the signed-in agent's account and all their data (required by the App Store and Google Play).
import { admin, cors, json, userFrom } from '../_shared/util.ts';

type Db = ReturnType<typeof admin>;

// every file under a folder, including sub-folders (folders come back from list() with id = null)
async function listAll(db: Db, prefix: string, out: string[] = []): Promise<string[]> {
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from('docs').list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const f of data || []) {
      const path = `${prefix}/${f.name}`;
      if (f.id) out.push(path); else await listAll(db, path, out);
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await userFrom(req); if (!user) return json({ error: 'Please sign in again.' }, 401);
  const db = admin();
  try {
    // remove every stored file in the agent's private folder (scans, policy PDFs, KYC files)
    const files = await listAll(db, user.id);
    for (let i = 0; i < files.length; i += 100) await db.storage.from('docs').remove(files.slice(i, i + 100));
  } catch (e) {
    console.error('file cleanup failed', e);
    return json({ error: 'Could not delete your files. Please try again.' }, 500);
  }
  // deleting the auth user cascades to the agent row and every agent-owned table
  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error) return json({ error: error.message }, 500);
  return json({ deleted: true });
});
