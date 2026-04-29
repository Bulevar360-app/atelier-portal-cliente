// One-off: prueba signInWithPassword usando la anon key (igual que el navegador).
// Uso: node scripts/test-login.mjs <email> <password>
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

const email = (process.argv[2] ?? '').trim().toLowerCase()
const password = process.argv[3] ?? ''
if (!email || !password) {
  console.error('Uso: node scripts/test-login.mjs <email> <password>')
  process.exit(1)
}

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

const { data, error } = await supabase.auth.signInWithPassword({ email, password })

if (error) {
  console.error('LOGIN FAILED:', {
    message: error.message,
    status: error.status,
    name: error.name,
    code: error.code,
  })
  process.exit(2)
}

console.log('LOGIN OK — sesión establecida')
console.log({
  user_id: data.user?.id,
  user_email: data.user?.email,
  session_expires_at: data.session?.expires_at,
})
