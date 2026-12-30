import { redirect } from 'next/navigation';
import { db } from '@/lib/supabase';
import { LoginForm } from './LoginForm';
export const metadata = { title: 'Log in' };
export default async function Page() {
  const { data } = await (await db()).auth.getUser(); if (data.user) redirect('/words');
  return <main><h1>Welcome to Kalam</h1><LoginForm /><p className="hint">Only your email, login and word list are saved online. Recordings and transcripts are not.</p></main>;
}
