'use server';
import { redirect } from 'next/navigation';
import { db } from '@/lib/supabase';

export type FormState = { error?: string; notice?: string };
export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim(), password = String(form.get('password') ?? ''), isNew = form.get('mode') === 'signup';
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return { error: 'Enter a valid email address.' };
  if (password.length < (isNew ? 10 : 1) || password.length > 72) return { error: isNew ? 'Use a password with 10 to 72 characters.' : 'Enter your password.' };
  const client = await db();
  if (isNew) {
    const { data, error } = await client.auth.signUp({ email, password });
    if (error) return { error: error.status === 429 ? 'Too many tries. Please wait and try again.' : 'The account could not be created. Try another email or a stronger password.' };
    if (!data.session) return { notice: 'If this email is new, check it for a confirmation link, then log in. If you already have an account, just log in.' };
  } else {
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) return { error: error.status === 429 ? 'Too many tries. Please wait and try again.' : 'The email or password is not right.' };
  }
  redirect('/words');
}
export async function logout() { const client = await db(); await client.auth.signOut({ scope: 'local' }); redirect('/login'); }
