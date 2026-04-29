// Lista todos los usuarios con role='admin' en la tabla profiles.
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const env = {}
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const trimmed = line.trim()
  if (!trimmed || trimmed.startsWith('#')) continue
  const eq = trimmed.indexOf('=')
  if (eq === -1) continue
  const key = trimmed.slice(0, eq).trim()
  let val = trimmed.slice(eq + 1).trim()
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1)
  }
  env[key] = val
}

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const { data: profiles, error } = await admin
  .from('profiles')
  .select('id, email, full_name, role')
  .eq('role', 'admin')

if (error) {
  console.error('select profiles error:', error)
  process.exit(1)
}

if (!profiles || profiles.length === 0) {
  console.log('No hay ningún user con role=admin en profiles.')
  process.exit(0)
}

console.log(`Admins (${profiles.length}):`)
for (const p of profiles) {
  const { data: { user } } = await admin.auth.admin.getUserById(p.id)
  console.log(`  - ${p.email}  (full_name: ${p.full_name ?? '-'})`)
  console.log(`      id: ${p.id}`)
  console.log(`      last_sign_in_at: ${user?.last_sign_in_at ?? 'never'}`)
  console.log(`      email_confirmed_at: ${user?.email_confirmed_at ?? '-'}`)
}
