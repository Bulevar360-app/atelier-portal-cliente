import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Profile } from '@/types/database'

export type Role = 'cliente' | 'admin'

export async function getCurrentUserAndRole(): Promise<{
  userId: string
  email: string
  role: Role
  profile: Profile
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!profile) redirect('/login')

  return {
    userId: user.id,
    email: user.email ?? profile.email,
    role: profile.role,
    profile,
  }
}

export async function requireAdmin(): Promise<{
  userId: string
  profile: Profile
}> {
  const { userId, role, profile } = await getCurrentUserAndRole()
  if (role !== 'admin') redirect('/dashboard')
  return { userId, profile }
}
