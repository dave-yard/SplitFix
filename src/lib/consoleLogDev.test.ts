import { afterEach, describe, expect, it, vi } from "vitest"
import "./consoleLogDev"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe("consoleLogDev", () => {
  it("writes logs in development mode", () => {
    vi.stubEnv("DEV", true)
    const log = vi.spyOn(console, "log").mockImplementation(() => {})

    consoleLogDev("development message")

    expect(log).toHaveBeenCalledWith("development message")
  })

  it("does not write logs outside development mode", () => {
    vi.stubEnv("DEV", false)
    const log = vi.spyOn(console, "log").mockImplementation(() => {})

    consoleLogDev("production message")

    expect(log).not.toHaveBeenCalled()
  })
})
