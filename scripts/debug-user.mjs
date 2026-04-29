// Diagnóstico one-off: estado de un usuario en auth.users
// Uso: node scripts/debug-user.mjs <email>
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

const target = (process.argv[2] ?? '').toLowerCase()
if (!target) {
  console.error('Uso: node scripts/debug-user.mjs <email>')
  process.exit(1)
}

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 })
if (error) {
  console.error('listUsers error:', error)
  process.exit(2)
}

const u = data.users.find((x) => x.email?.toLowerCase() === target)
if (!u) {
  console.log(`No existe ningún usuario con email ${target}`)
  console.log(`Lista de emails actuales (${data.users.length}):`)
  data.users.forEach((x) => console.log(`  - ${x.email}`))
  process.exit(0)
}

console.log(`Usuario encontrado: ${u.email}`)
console.log(JSON.stringify({
  id: u.id,
  email: u.email,
  email_confirmed_at: u.email_confirmed_at,
  invited_at: u.invited_at,
  confirmed_at: u.confirmed_at,
  last_sign_in_at: u.last_sign_in_at,
  created_at: u.created_at,
  updated_at: u.updated_at,
  app_metadata: u.app_metadata,
  user_metadata: u.user_metadata,
  identities: u.identities?.map((i) => ({
    provider: i.provider,
    last_sign_in_at: i.last_sign_in_at,
  })),
}, null, 2))
