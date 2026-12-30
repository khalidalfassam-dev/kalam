'use client';
export default function ErrorPage({ reset }: { reset: () => void }) { return <main><h1>Something went wrong</h1><p>Please try again. If it keeps happening, refresh the page.</p><button onClick={reset}>Try again</button></main>; }
