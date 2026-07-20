import { ReactNode, StrictMode } from 'react';
import '../styles/global.css';
import { SyncEngineProvider } from '../core/persistence';


export const metadata = {
  title: 'Paper Graph',
  description: 'Paper Graph is a web application for visualizing and exploring academic papers and their relationships.',
};

export default function RootLayout({ children }: {
  children: ReactNode;
}) {
  return (
    <StrictMode>
      <html lang="en">
        <body className="bg-slate-50 text-[14px] text-slate-700 antialiased">
          <main className="min-h-screen">
            <SyncEngineProvider>
              {children}
            </SyncEngineProvider>
          </main>
        </body>
      </html>
    </StrictMode>
  );
}
