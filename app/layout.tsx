import { ReactNode, StrictMode } from 'react';
import '../styles/global.css';


export const metadata = {
  title: 'Study Space',
  description: 'Notes in Philosophy, Mathematics and Computer Science',
};

export default function RootLayout({ children }: {
  children: ReactNode;
}) {
  return (
    <StrictMode>
      <html lang="en">
        <body className="bg-white text-[14px] text-gray-600">
          <main className="mt-4 mx-2 sm:mx-10">
            {children}
          </main>
        </body>
      </html>
    </StrictMode>
  );
}