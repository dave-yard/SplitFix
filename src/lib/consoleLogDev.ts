declare global {
  var consoleLogDev: (...args: Parameters<typeof console.log>) => void
}

export function isDevelopment() {
  return (
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
  )
}

globalThis.consoleLogDev = (...args) => {
  if (isDevelopment()) {
    console.log(...args)
  }
}

export {}
