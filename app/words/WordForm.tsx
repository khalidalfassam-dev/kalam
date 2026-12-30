'use client';
import { useActionState, useState, useTransition } from 'react';
import { lookUp, saveWord, type Lookup } from './actions';

export function WordForm() {
  const [state, action, saving] = useActionState(saveWord, {}), [answer, setAnswer] = useState<Lookup | null>(null), [checking, begin] = useTransition(), [heard, setHeard] = useState(''), [english, setEnglish] = useState('');
  return (<form className="card" action={action}>
    <h2>Add a word</h2>
    <label htmlFor="heard">How it appears in Arabic letters</label><input id="heard" name="heard" dir="rtl" lang="ar" placeholder="ميتنق" maxLength={40} value={heard} onChange={(e) => setHeard(e.target.value)} required />
    <label htmlFor="english">Correct English spelling</label>
    <div className="row"><input id="english" name="english" dir="ltr" placeholder="meeting" maxLength={40} value={english} onChange={(e) => { setEnglish(e.target.value); setAnswer(null); }} required /><button type="button" className="quiet" disabled={checking || !english.trim()} onClick={() => begin(async () => setAnswer(await lookUp(english).catch(() => ({ error: 'The dictionary is not answering.' }))))}>{checking ? 'Checking…' : 'Check in dictionary'}</button></div>
    <p className="hint">Checking sends only this English word to dictionaryapi.dev. Do not enter private names or text from a private recording.</p>
    <div role="status">{answer && ('error' in answer ? <p className="error">{answer.error}</p> : answer.found ? <p><strong>{answer.word}</strong> <em>{answer.kind}</em>: {answer.meaning}</p> : <p>“{answer.word}” is not in the dictionary. Check the spelling. Brand names are fine to save.</p>)}</div>
    {state.error && <p className="error" role="alert">{state.error}</p>}{state.saved && <p className="good" role="status">Saved “{state.saved}”.</p>}
    <button disabled={saving}>{saving ? 'Saving…' : 'Save word'}</button>
  </form>);
}
