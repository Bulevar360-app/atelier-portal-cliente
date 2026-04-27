import { redirect } from 'next/navigation'

// El middleware gestiona la redirección según auth.
// Esta página simplemente apunta al dashboard.
export default function Home() {
  redirect('/dashboard')
}
