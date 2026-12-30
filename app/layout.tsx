import type { Metadata, Viewport } from 'next';
import { Header } from '@/components/Header';
import './globals.css';
export const metadata: Metadata = { title: { default: 'Kalam: private mixed-language transcripts', template: '%s · Kalam' }, description: 'Speak Kuwaiti Arabic and English, and see your words live on your own laptop.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body><Header />{children}</body></html>; }
