import "server-only"

import {createClient, SupabaseClient} from "@supabase/supabase-js"

let highFiveServerSupabase: SupabaseClient | null = null

export function getHighFiveServerSupabase(): SupabaseClient {
  if (highFiveServerSupabase) return highFiveServerSupabase

  const url = process.env.SUPABASE_URL
  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!url || !secretKey) {
    throw new Error("The Relay service is not configured.")
  }

  highFiveServerSupabase = createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
  return highFiveServerSupabase
}
