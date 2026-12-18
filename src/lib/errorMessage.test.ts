import { describe, expect, it } from "vitest"
import { getActionErrorMessage } from "./errorMessage"

describe("getActionErrorMessage", () => {
  it("übersetzt bekannte Datenbankmeldungen", () => {
    expect(
      getActionErrorMessage({
        message: "Items can only be changed on open expense lists.",
      })
    ).toBe(
      "Die Position kann nur in einer offenen Liste angelegt oder geändert werden."
    )
  })

  it("übersetzt neue Aufteilungsfehler", () => {
    expect(
      getActionErrorMessage({
        message: "Percentage shares must total exactly 100 percent.",
      })
    ).toBe("Die Prozentanteile müssen zusammen genau 100 % ergeben.")
  })

  it.each([
    [
      "Authentication required.",
      "Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.",
    ],
    ["Expense list not found.", "Die Ausgabenliste wurde nicht gefunden."],
    [
      "Invalid receipt storage path.",
      "Der Speicherpfad des Belegs ist ungültig. Bitte lade den Beleg erneut hoch.",
    ],
    [
      "A receipt with a saved amount must be previewed, not replaced.",
      "Ein Bon mit gespeichertem Betrag muss erst geprüft werden, bevor der Betrag ersetzt wird.",
    ],
    [
      "A receipt requiring review is not a manual override.",
      "Ein Bon mit Prüfbedarf kann nicht durch eine manuelle Betragseingabe ersetzt werden.",
    ],
    [
      "Receipt sub-items must be an array.",
      "Die Bon-Unterpositionen haben ein ungültiges Format.",
    ],
    [
      "Receipt sub-items are invalid.",
      "Die Bon-Unterpositionen enthalten ungültige Angaben.",
    ],
    [
      "The receipt is currently being processed.",
      "Der Bon wird gerade verarbeitet. Bitte warte, bevor du es erneut versuchst.",
    ],
    [
      "Only group admins can mark an expense list as paid.",
      "Nur Gruppen-Admins können eine gesamte Ausgabenliste als bezahlt markieren.",
    ],
  ])("übersetzt neue Datenbankmeldung %s", (message, expected) => {
    expect(getActionErrorMessage(new Error(message))).toBe(expected)
  })

  it("übersetzt den RPC-Fehler für Unterpositionen über der Bon-Summe", () => {
    expect(
      getActionErrorMessage(
        new Error("Receipt sub-items exceed the receipt total.")
      )
    ).toBe("Die Unterpositionen übersteigen die Bon-Summe.")
  })

  it("übersetzt technische Fehler und rät nicht zu einem sofortigen Retry", () => {
    expect(
      getActionErrorMessage(
        new Error("Edge Function returned a non-2xx status code")
      )
    ).toBe(
      "Der Bon und die Belegdatei bleiben gespeichert. Die Verarbeitung konnte nicht abgeschlossen werden. Bitte prüfe den Bon in der Liste und warte bei einem Kontingentfehler einige Minuten, bevor du es erneut versuchst."
    )
  })

  it("weist beim Verarbeitungsfehler auf den gespeicherten Bon hin", () => {
    expect(
      getActionErrorMessage(
        new Error(
          "Der Bon und das Belegbild wurden gespeichert, aber die Verarbeitung ist noch offen. Edge Function returned a non-2xx status code"
        )
      )
    ).toBe(
      "Der Bon und die Belegdatei bleiben gespeichert. Die Verarbeitung konnte nicht abgeschlossen werden. Bitte prüfe den Bon in der Liste und warte bei einem Kontingentfehler einige Minuten, bevor du es erneut versuchst."
    )
  })

  it("übersetzt typische Fehler bei Übertragungen", () => {
    expect(
      getActionErrorMessage(
        new Error("Source and target expense lists must be open.")
      )
    ).toBe("Übertragen ist nur zwischen offenen Listen möglich.")
    expect(
      getActionErrorMessage(
        new Error("This item has already been transferred.")
      )
    ).toBe("Diese Position wurde bereits übertragen.")
    expect(
      getActionErrorMessage(new Error("Receipt is not fully itemized."))
    ).toBe(
      "Der Bon muss vollständig aufgeschlüsselt sein, bevor er übertragen werden kann."
    )
  })

  it("übersetzt RPC-Fehler beim Bon-Upload nicht als Übertragungsfehler", () => {
    expect(
      getActionErrorMessage(
        new Error(
          "Der Bon wurde angelegt, aber das Belegbild konnte nicht hochgeladen werden. Items can only be changed on open expense lists."
        )
      )
    ).toBe(
      "Die Position kann nur in einer offenen Liste angelegt oder geändert werden."
    )
  })

  it("liest die konkrete RPC-Ursache aus einem Upload-Cause-Fehler", () => {
    const rpcError = new Error(
      "The receipt storage path must be inside the list folder."
    )
    const uploadError = new Error("Der Upload ist fehlgeschlagen.", {
      cause: rpcError,
    })

    expect(getActionErrorMessage(uploadError)).toBe(
      "Der Belegpfad ist ungültig. Bitte versuche den Upload erneut."
    )
  })

  it("zeigt einen tatsächlichen Datenbankstatus statt einer Übertragungsmeldung", () => {
    expect(
      getActionErrorMessage(
        new Error("Expense list status is not open: completed")
      )
    ).toBe(
      "Die Datenbank zeigt die Liste nicht als offen. Bitte lade die Liste neu oder prüfe den aktuellen Listenstatus."
    )
  })

  it("lässt unbekannte Meldungen unverändert durch", () => {
    expect(getActionErrorMessage(new Error("Verbindung fehlgeschlagen"))).toBe(
      "Verbindung fehlgeschlagen"
    )
  })

  it("nutzt einen Standardtext ohne lesbare Meldung", () => {
    expect(getActionErrorMessage(null)).toBe(
      "Die Aktion konnte nicht ausgeführt werden."
    )
  })
})
