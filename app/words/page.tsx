import { requireUser } from '@/lib/supabase';
import { deleteWord } from './actions';
import { WordForm } from './WordForm';
export const metadata = { title: 'My words' };
export default async function Page() {
  const { client } = await requireUser(), { data, error } = await client.from('words').select('id, heard, english').order('created_at', { ascending: false }).limit(500);
  return (<main>
    <h1>My words</h1>
    <p>Teach Kalam the English words you mix into Kuwaiti. Your transcripts will then show them in English letters.</p>
    <WordForm />
    <section className="card"><h2>Saved words</h2>
      {error ? <p className="error" role="alert">Your words could not be loaded. Please refresh the page.</p> : !data.length ? <p>No words yet. Add your first one above.</p> :
        <ul className="words">{data.map((w) => <li key={w.id}><p><bdi lang="ar">{w.heard}</bdi> → <bdi><strong>{w.english}</strong></bdi></p><form action={deleteWord}><input type="hidden" name="id" value={w.id} /><button className="quiet" aria-label={`Delete ${w.english}`}>Delete</button></form></li>)}</ul>}
    </section>
  </main>);
}
