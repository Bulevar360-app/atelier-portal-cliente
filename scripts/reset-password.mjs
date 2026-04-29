// One-off: fija una password para un usuario sin pasar por email.
// Uso: node scripts/reset-password.mjs <email> <nueva-password>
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
const newPassword = process.argv[3] ?? ''
if (!target || newPassword.length < 8) {
  console.error('Uso: node scripts/reset-password.mjs <email> <nueva-password-min-8-chars>')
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
  console.error(`No existe ningún usuario con email ${target}`)
  process.exit(3)
}

const { error: updErr } = await admin.auth.admin.updateUserById(u.id, {
  password: newPassword,
})

if (updErr) {
  console.error('updateUserById error:', updErr)
  process.exit(4)
}

console.log(`Password actualizada para ${u.email} (id ${u.id}).`)
console.log(`Prueba el login en /login con esa password.`)
