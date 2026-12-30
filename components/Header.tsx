import Link from 'next/link';
import { logout } from '@/app/login/actions';
import { db } from '@/lib/supabase';
export async function Header() {
  const { data } = await (await db()).auth.getUser();
  return <header className="top"><nav className="bar" aria-label="Main"><Link className="brand" href="/">Kalam <span lang="ar">كلام</span></Link>
    {data.user ? <><Link href="/transcribe">Transcribe</Link><Link href="/words">My words</Link><form action={logout}><button className="quiet">Log out</button></form></> : <Link href="/login">Log in</Link>}</nav></header>;
}
