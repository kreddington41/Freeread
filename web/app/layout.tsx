import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Freeread',
  description: 'Preview any website freely',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
