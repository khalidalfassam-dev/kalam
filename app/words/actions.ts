'use server';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/supabase';
import { ENGLISH, HEARD, isLookup } from '@/lib/words';

export type SaveState = { error?: string; saved?: string };
export type Lookup = { word: string; found: boolean; kind?: string; meaning?: string } | { error: string };

export async function saveWord(_: SaveState, form: FormData): Promise<SaveState> {
  const { client } = await requireUser();
  const heard = String(form.get('heard') ?? '').trim().normalize('NFC').replace(/[\u064B-\u065F\u0670\u0640]/g, ''), english = String(form.get('english') ?? '').trim().replace(/\s+/g, ' ');
  if (!HEARD.test(heard)) return { error: 'Write one word in Arabic letters, without spaces.' };
  if (!ENGLISH.test(english)) return { error: 'Write the English spelling with English letters, up to 40 characters.' };
  const { error } = await client.from('words').insert({ heard, english });
  if (error) return { error: error.code === '23505' ? 'This Arabic spelling is already in your list. Delete it first to change it.' : 'The word could not be saved. Please try again.' };
  revalidatePath('/words'); return { saved: english };
}
export async function deleteWord(form: FormData) {
  const { client } = await requireUser(), id = String(form.get('id') ?? '');
  if (/^[0-9a-f-]{36}$/.test(id)) { const { error } = await client.from('words').delete().eq('id', id); if (error) throw new Error('The word could not be deleted.'); }
  revalidatePath('/words');
}
// Sends only the one word the user typed here to the dictionary. Nothing from a transcript reaches this.
export async function lookUp(input: string): Promise<Lookup> {
  await requireUser();
  const word = String(input).trim().toLowerCase();
  if (!isLookup(word)) return { error: 'Type one English word to check.' };
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (res.status === 404) return { word, found: false };
    if (!res.ok) throw new Error();
    const m = (await res.json())?.[0]?.meanings?.[0], meaning = m?.definitions?.[0]?.definition;
    return typeof meaning === 'string' ? { word, found: true, kind: String(m.partOfSpeech ?? '').slice(0, 30), meaning: meaning.slice(0, 300) } : { word, found: false };
  } catch { return { error: 'The dictionary is not answering. You can still save the word.' }; }
}
