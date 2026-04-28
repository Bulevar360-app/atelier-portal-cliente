import type { Metadata } from 'next'
import { Orbitron, Sora, Roboto } from 'next/font/google'
import './globals.css'

const roboto = Roboto({
  weight: ['300', '400', '500', '700'],
  subsets: ['latin'],
  variable: '--font-roboto',
  display: 'swap',
})

const orbitron = Orbitron({
  weight: ['500', '600', '700', '800'],
  subsets: ['latin'],
  variable: '--font-orbitron',
  display: 'swap',
})

const sora = Sora({
  weight: ['400', '500', '600'],
  subsets: ['latin'],
  variable: '--font-sora',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'Portal Cliente — Atelier Digital',
    template: '%s | Atelier Digital',
  },
  description: 'Portal privado de clientes de Atelier Digital. Accede a tus facturas, tickets de soporte, informes y plan.',
  robots: { index: false, follow: false },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es" className={`${roboto.variable} ${orbitron.variable} ${sora.variable}`}>
      <body className="bg-dark text-zinc-900 antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  )
}
