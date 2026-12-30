import { requireUser } from '@/lib/supabase';
import { Transcriber } from './Transcriber';
export const metadata = { title: 'Transcribe' };
export default async function Page() {
  const { client } = await requireUser(), { data } = await client.from('words').select('heard, english').limit(500);
  return <main><h1>Speak, and see your words</h1><Transcriber words={data ?? []} /></main>;
}
