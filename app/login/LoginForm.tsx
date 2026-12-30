'use client';
import { useActionState, useState } from 'react';
import { login } from './actions';

export function LoginForm() {
  const [isNew, setIsNew] = useState(false), [state, action, pending] = useActionState(login, {});
  return (<form action={action} className="card">
    <h2>{isNew ? 'Create an account' : 'Log in'}</h2>
    <input type="hidden" name="mode" value={isNew ? 'signup' : 'login'} />
    <label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
    <label htmlFor="password">Password{isNew && ' (at least 10 characters)'}</label><input id="password" name="password" type="password" autoComplete={isNew ? 'new-password' : 'current-password'} minLength={isNew ? 10 : undefined} maxLength={72} required />
    {state.error && <p className="error" role="alert">{state.error}</p>}{state.notice && <p role="status">{state.notice}</p>}
    <div className="row" style={{ marginTop: '1rem' }}><button disabled={pending}>{pending ? 'Please wait…' : isNew ? 'Create account' : 'Log in'}</button><button type="button" className="quiet" onClick={() => setIsNew(!isNew)}>{isNew ? 'I have an account' : 'Create an account'}</button></div>
  </form>);
}
