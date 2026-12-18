const MAX_RECEIPT_PDF_PAGES = 3

export async function renderReceiptPdfPages(file: Blob): Promise<File[]> {
  const pdfjs = await import("pdfjs-dist")
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString()
  const loadingTask = pdfjs.getDocument({
    data: await file.arrayBuffer(),
  })
  const document = await loadingTask.promise

  try {
    if (document.numPages < 1) {
      throw new Error("Das PDF enthält keine Seiten.")
    }
    if (document.numPages > MAX_RECEIPT_PDF_PAGES) {
      throw new Error(
        "PDF-Belege dürfen höchstens 3 Seiten haben. Bitte teile das PDF auf und versuche es erneut."
      )
    }

    const images: File[] = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const baseViewport = page.getViewport({ scale: 1 })
      const scale = Math.min(
        2,
        1800 / Math.max(baseViewport.width, baseViewport.height)
      )
      const viewport = page.getViewport({ scale })
      const canvas = window.document.createElement("canvas")
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)

      const context = canvas.getContext("2d")
      if (!context) {
        throw new Error("Die PDF-Seite konnte nicht dargestellt werden.")
      }

      await page.render({ canvas, canvasContext: context, viewport }).promise
      const image = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob)
            } else {
              reject(
                new Error("Die PDF-Seite konnte nicht umgewandelt werden.")
              )
            }
          },
          "image/jpeg",
          0.9
        )
      })
      images.push(
        new File([image], `receipt-page-${pageNumber}.jpg`, {
          type: "image/jpeg",
        })
      )
    }

    return images
  } finally {
    await loadingTask.destroy()
  }
}
