import { createClient, type SupabaseClient } from "@supabase/supabase-js"

interface SupabaseRuntimeConfig {
  url: string
  publishableKey: string
}

declare global {
  var __SPLITFIX_SUPABASE_CONFIG__:
    | { url: string; publishableKey: string }
    | undefined
}

let supabaseClient: SupabaseClient | undefined

function getSupabaseConfiguration() {
  const config = globalThis.__SPLITFIX_SUPABASE_CONFIG__
  return {
    url: config?.url?.trim() ?? "",
    publishableKey: config?.publishableKey?.trim() ?? "",
  }
}

export function getSupabaseConfigurationError(): string | null {
  const { url, publishableKey } = getSupabaseConfiguration()
  if (!url || !publishableKey) {
    return "Die Supabase-Konfiguration fehlt. Bitte trage Projekt-URL und Publishable Key in public/supabase-config.json ein."
  }

  try {
    const parsedUrl = new URL(url)
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      return "Die Supabase-Projekt-URL muss mit https:// beginnen."
    }
  } catch {
    return "Die Supabase-Projekt-URL ist ungültig."
  }

  return null
}

export function getSupabaseClient(): SupabaseClient {
  const configurationError = getSupabaseConfigurationError()
  if (configurationError) {
    throw new Error(configurationError)
  }

  if (!supabaseClient) {
    const { url, publishableKey } = getSupabaseConfiguration()
    supabaseClient = createClient(url, publishableKey)
  }

  return supabaseClient
}
