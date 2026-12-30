import Link from 'next/link';
export default function Home() {
  return (<main>
    <h1>Your voice notes, in the words you really used</h1>
    <p>Kuwaiti Arabic speakers who mix in English have trouble turning voice notes into text, because most tools translate, misspell or upload their words. Kalam gives them a mixed-language transcript that stays on their own laptop.</p>
    <div className="row"><Link className="button" href="/transcribe">Transcribe a voice note</Link><Link className="button quiet" href="/words">Manage my words</Link></div>
    <section className="card" aria-label="Example"><h2>Example (made up)</h2><ol className="lines"><li dir="rtl">باچر عندي meeting مع الـ team، وعقبها بروح الـ gym.</li><li dir="ltr">Please send me the file قبل الاجتماع.</li></ol><p className="hint">Each line runs in the direction of its main language.</p></section>
    <section className="card"><h2>What stays private</h2><p>Recordings and transcripts stay on your laptop. Only your email, login and word list are saved online. Transcription needs the Kalam helper on a Windows laptop; on a phone you can manage your words.</p></section>
  </main>);
}
