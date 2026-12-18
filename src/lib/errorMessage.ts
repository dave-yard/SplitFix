const databaseMessages: Record<string, string> = {
  "Authentication required.":
    "Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.",
  "Expense list status is not open":
    "Die Datenbank zeigt die Liste nicht als offen. Bitte lade die Liste neu oder prüfe den aktuellen Listenstatus.",
  "Items can only be changed on open expense lists.":
    "Die Position kann nur in einer offenen Liste angelegt oder geändert werden.",
  "The expense list does not exist.": "Die Ausgabenliste gibt es nicht mehr.",
  "Expense list not found.": "Die Ausgabenliste wurde nicht gefunden.",
  "Receipt item not found.": "Der Bonkopf wurde nicht gefunden.",
  "The item is not a receipt.": "Die Position ist kein Bon.",
  "The item is not a receipt header.": "Die Position ist kein Bonkopf.",
  "Receipt storage path must be inside the list folder and start with the receipt item ID.":
    "Der Belegpfad ist ungültig. Bitte versuche den Upload erneut.",
  "The receipt storage path must be inside the list folder.":
    "Der Belegpfad ist ungültig. Bitte versuche den Upload erneut.",
  "A different file is already linked to this receipt.":
    "Für diesen Bon ist bereits eine andere Datei gespeichert.",
  "Invalid receipt storage path.":
    "Der Speicherpfad des Belegs ist ungültig. Bitte lade den Beleg erneut hoch.",
  "The receipt is currently being processed.":
    "Der Bon wird gerade verarbeitet. Bitte warte, bevor du es erneut versuchst.",
  "The receipt is not waiting for an upload.":
    "Der Bon wartet nicht mehr auf einen Upload.",
  "The receipt cannot be processed from its current status.":
    "Dieser Bon kann in seinem aktuellen Status nicht erneut verarbeitet werden.",
  "The receipt image has not been uploaded.":
    "Für diesen Bon wurde noch keine Belegdatei gespeichert.",
  "The receipt has no linked storage path.":
    "Für diesen Bon fehlt der Pfad zur Belegdatei.",
  "Receipt processing is no longer active.":
    "Die Belegverarbeitung ist nicht mehr aktiv. Bitte lade den Bonstatus neu.",
  "A receipt requiring review must not have a saved amount.":
    "Der Bon benötigt eine Prüfung, bevor ein Betrag gespeichert werden kann.",
  "A receipt requiring review is not a manual override.":
    "Ein Bon mit Prüfbedarf kann nicht durch eine manuelle Betragseingabe ersetzt werden.",
  "A receipt with a saved amount must be previewed, not replaced.":
    "Ein Bon mit gespeichertem Betrag muss erst geprüft werden, bevor der Betrag ersetzt wird.",
  "Receipt sub-items must be an array.":
    "Die Bon-Unterpositionen haben ein ungültiges Format.",
  "Receipt sub-items are invalid.":
    "Die Bon-Unterpositionen enthalten ungültige Angaben.",
  "The receipt cannot be completed manually from its current status.":
    "Der Betrag kann für diesen Bon in seinem aktuellen Status nicht manuell gespeichert werden.",
  "A manual receipt amount requires explicit confirmation before replacement.":
    "Der manuell eingetragene Betrag darf nur nach einer ausdrücklichen Prüfung ersetzt werden.",
  "The receipt cannot be completed by AI from its current status.":
    "Der KI-Vorschlag kann für diesen Bon in seinem aktuellen Status nicht übernommen werden.",
  "The receipt total does not match its sub-items.":
    "Die Bon-Summe stimmt nicht mit den Unterpositionen überein.",
  "You are not allowed to perform this action on items.":
    "Dazu hast du bei Positionen keine Berechtigung.",
  "Archived groups are read-only.":
    "Archivierte Gruppen sind nur lesbar und können nicht geändert werden.",
  "Item name must contain between 1 and 120 characters.":
    "Die Bezeichnung muss zwischen 1 und 120 Zeichen lang sein.",
  "The amount must be greater than zero.": "Der Betrag muss größer als 0 sein.",
  "The payer must be a member of this group.":
    "Die zahlende Person muss Mitglied dieser Gruppe sein.",
  "The payer must be a non-removed member of this group.":
    "Die zahlende Person muss ein nicht entferntes Mitglied dieser Gruppe sein.",
  "Cannot replace a payer without remaining group members.":
    "Der Zahler kann nicht entfernt werden, weil keine anderen Gruppenmitglieder verbleiben.",
  "Cannot convert a negative item or an overfilled receipt.":
    "Das Mitglied kann nicht entfernt werden: Eine betroffene Position ist negativ oder ein Bon enthält zu hohe Unterpositionen.",
  "The existing item allocation is invalid.":
    "Das Mitglied kann nicht entfernt werden, weil eine bestehende Aufteilung ungültig ist.",
  "The converted item allocation is invalid.":
    "Das Mitglied kann nicht entfernt werden, weil die Aufteilung nicht vollständig übertragen werden konnte.",
  "The selected person must be a member of this group.":
    "Die ausgewählte Person muss Mitglied dieser Gruppe sein.",
  "You are not a member of this group.": "Du bist kein Mitglied dieser Gruppe.",
  "You are not allowed to edit item splits.":
    "Du darfst die Verteilung dieser Position nicht bearbeiten.",
  "Only group admins can change the group split default.":
    "Nur Gruppen-Admins dürfen den Verteilungsstandard der Gruppe ändern.",
  "The split rule is invalid.": "Die Verteilungseinstellungen sind ungültig.",
  "The split mode is invalid.":
    "Bitte einen gültigen Verteilungsmodus auswählen.",
  "The split shares are invalid.":
    "Die eingetragenen Verteilungswerte sind ungültig.",
  "The split contains an unknown or duplicate group member.":
    "Die Verteilung enthält ein unbekanntes oder doppeltes Gruppenmitglied.",
  "Percentage shares must total exactly 100 percent.":
    "Die Prozentanteile müssen zusammen genau 100 % ergeben.",
  "Fixed split amounts cannot exceed the item amount.":
    "Die festen Beträge dürfen den Positionsbetrag nicht überschreiten.",
  "The item does not exist.": "Die Position gibt es nicht mehr.",
  "You are not allowed to mark this expense list as paid.":
    "Du darfst diese Ausgabenliste nicht als bezahlt markieren.",
  "Only group admins can mark an expense list as paid.":
    "Nur Gruppen-Admins können eine gesamte Ausgabenliste als bezahlt markieren.",
  "Only completed expense lists can be marked as paid.":
    "Nur erledigte Ausgabenlisten können als bezahlt markiert werden.",
  "The expense list is already marked as paid.":
    "Die Ausgabenliste ist bereits als bezahlt markiert.",
  "The settlement payments are invalid.":
    "Die Erstattungsvorschläge sind ungültig.",
  "The settlement contains an unknown group member.":
    "Die Erstattung enthält eine unbekannte Person.",
  "The expense list payment does not exist.":
    "Die Erstattung gibt es nicht mehr.",
  "The expense list payment is already paid.":
    "Die Erstattung wurde bereits bestätigt.",
  "Only the recipient or a group admin can confirm this payment.":
    "Nur die empfangende Person oder ein Gruppen-Admin kann diese Zahlung bestätigen.",
  "The settlement payments do not match the list calculation.":
    "Die Erstattungen entsprechen nicht mehr der aktuellen Abrechnung.",
  "The sub-items exceed the total amount of a receipt.":
    "Die Unterpositionen übersteigen die Bon-Summe.",
  "Receipt sub-items exceed the receipt total.":
    "Die Unterpositionen übersteigen die Bon-Summe.",
  "Only group admins can create lists.":
    "Nur Gruppen-Admins dürfen Listen erstellen.",
  "List name must contain between 1 and 80 characters.":
    "Der Listenname muss zwischen 1 und 80 Zeichen lang sein.",
}

function readMessage(error: unknown) {
  if (error instanceof Error) {
    if ("cause" in error && error.cause instanceof Error) {
      return readMessage(error.cause)
    }
    return error.message
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    if ("cause" in error && error.cause instanceof Error) {
      return readMessage(error.cause)
    }
    return error.message
  }

  return null
}

export function getActionErrorMessage(error: unknown) {
  const message = readMessage(error)
  if (!message) {
    return "Die Aktion konnte nicht ausgeführt werden."
  }

  if (databaseMessages[message]) {
    return databaseMessages[message]
  }

  for (const [databaseMessage, translatedMessage] of Object.entries(
    databaseMessages
  )) {
    if (message.toLowerCase().includes(databaseMessage.toLowerCase())) {
      return translatedMessage
    }
  }

  const normalizedMessage = message.toLowerCase()
  if (
    normalizedMessage.includes("edge function returned a non-2xx status code")
  ) {
    return "Der Bon und die Belegdatei bleiben gespeichert. Die Verarbeitung konnte nicht abgeschlossen werden. Bitte prüfe den Bon in der Liste und warte bei einem Kontingentfehler einige Minuten, bevor du es erneut versuchst."
  }

  if (
    normalizedMessage.includes("transfer") &&
    (normalizedMessage.includes("permission") ||
      normalizedMessage.includes("allowed"))
  ) {
    return "Du hast keine Berechtigung, diese Position zu übertragen."
  }
  if (
    normalizedMessage.includes("transfer") &&
    normalizedMessage.includes("already")
  ) {
    return "Diese Position wurde bereits übertragen."
  }
  if (
    normalizedMessage.includes("group") &&
    (normalizedMessage.includes("same") ||
      normalizedMessage.includes("different"))
  ) {
    return "Quell- und Zielliste müssen zur selben Gruppe gehören."
  }
  if (
    normalizedMessage.includes("source") &&
    normalizedMessage.includes("target") &&
    normalizedMessage.includes("list")
  ) {
    return "Übertragen ist nur zwischen offenen Listen möglich."
  }
  if (
    normalizedMessage.includes("receipt") &&
    (normalizedMessage.includes("incomplete") ||
      normalizedMessage.includes("itemized") ||
      normalizedMessage.includes("remainder") ||
      normalizedMessage.includes("unitemized"))
  ) {
    return "Der Bon muss vollständig aufgeschlüsselt sein, bevor er übertragen werden kann."
  }

  return message
}
