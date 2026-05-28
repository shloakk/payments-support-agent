import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'XTrace Payment Support Agent',
  description: 'B2C payment support with persistent memory',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900 antialiased">{children}</body>
    </html>
  );
}
