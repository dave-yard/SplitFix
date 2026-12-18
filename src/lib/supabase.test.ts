import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const createClient = vi.fn(() => ({ marker: "supabase-client" }))

vi.mock("@supabase/supabase-js", () => ({
  createClient,
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("Supabase configuration", () => {
  it("rejects missing configuration", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "")
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "")
    const { getSupabaseConfigurationError, getSupabaseClient } =
      await import("./supabase")

    expect(getSupabaseConfigurationError()).toBe(
      "Die Supabase-Konfiguration fehlt. Bitte hinterlege Projekt-URL und Publishable Key in der .env-Datei und starte den Entwicklungsserver neu."
    )
    expect(() => getSupabaseClient()).toThrow(
      "Die Supabase-Konfiguration fehlt"
    )
  })

  it("rejects invalid URLs and protocols", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "not-a-url")
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "publishable-key")
    const first = await import("./supabase")
    expect(first.getSupabaseConfigurationError()).toBe(
      "Die Supabase-Projekt-URL ist ungültig."
    )

    vi.resetModules()
    vi.stubEnv("VITE_SUPABASE_URL", "ftp://example.supabase.co")
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "publishable-key")
    const second = await import("./supabase")
    expect(second.getSupabaseConfigurationError()).toBe(
      "Die Supabase-Projekt-URL muss mit https:// beginnen."
    )
  })

  it("creates and reuses one configured client", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://project.supabase.co")
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "publishable-key")
    const { getSupabaseClient } = await import("./supabase")

    const first = getSupabaseClient()
    const second = getSupabaseClient()

    expect(first).toBe(second)
    expect(createClient).toHaveBeenCalledOnce()
    expect(createClient).toHaveBeenCalledWith(
      "https://project.supabase.co",
      "publishable-key"
    )
  })
})
