import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/components/AppProvider';
import AppShell from '@/components/AppShell';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '1stPrompt — AI Social Media Prompt Marketplace',
  description:
    'Copy verified AI prompts for small business social media creatives. 500+ ready-to-use templates for fashion, beauty salons, restaurants, electronics, jewellery, and retail.',
  openGraph: {
    title: '1stPrompt — AI Social Media Prompt Marketplace',
    description:
      'Copy verified AI prompts for small business social media creatives. 500+ ready-to-use templates.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '1stPrompt — AI Social Media Prompt Marketplace',
    description:
      'Copy verified AI prompts for small business social media creatives.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={plusJakartaSans.variable}
    >
      <body
        className="min-h-screen bg-[#FFFFFF] font-sans text-[#09090B] antialiased selection:bg-[#EEF2FF] selection:text-[#0038FF]"
        suppressHydrationWarning
      >
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
