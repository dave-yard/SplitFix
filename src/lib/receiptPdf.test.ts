import { beforeEach, describe, expect, it, vi } from "vitest"
import { getDocument } from "pdfjs-dist"
import { renderReceiptPdfPages } from "./receiptPdf"

vi.mock("pdfjs-dist", () => ({
  getDocument: vi.fn(),
  GlobalWorkerOptions: { workerSrc: "" },
}))

describe("renderReceiptPdfPages", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it("renders all PDF pages to JPEG files and releases the document", async () => {
    const destroy = vi.fn().mockResolvedValue(undefined)
    const render = vi.fn().mockReturnValue({ promise: Promise.resolve() })
    const getPage = vi.fn().mockImplementation(async (pageNumber: number) => ({
      getViewport: vi.fn().mockImplementation(({ scale }: { scale: number }) => ({
        width: 900 * scale,
        height: 1200 * scale,
      })),
      render: vi.fn().mockImplementation(() => render()),
      pageNumber,
    }))
    vi.mocked(getDocument).mockReturnValue({
      promise: Promise.resolve({ numPages: 2, getPage, destroy }),
    } as never)

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      {} as CanvasRenderingContext2D
    )
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
      (callback) => {
        callback(new Blob(["jpeg"], { type: "image/jpeg" }))
      }
    )

    const pages = await renderReceiptPdfPages(
      new Blob(["pdf"], { type: "application/pdf" })
    )

    expect(pages).toHaveLength(2)
    expect(pages.map((page) => page.name)).toEqual([
      "receipt-page-1.jpg",
      "receipt-page-2.jpg",
    ])
    expect(pages.every((page) => page.type === "image/jpeg")).toBe(true)
    expect(getPage).toHaveBeenNthCalledWith(1, 1)
    expect(getPage).toHaveBeenNthCalledWith(2, 2)
    expect(destroy).toHaveBeenCalledOnce()
  })

  it("rejects PDFs without pages", async () => {
    const destroy = vi.fn().mockResolvedValue(undefined)
    vi.mocked(getDocument).mockReturnValue({
      promise: Promise.resolve({ numPages: 0, destroy }),
    } as never)

    await expect(
      renderReceiptPdfPages(
        new Blob(["pdf"], { type: "application/pdf" })
      )
    ).rejects.toThrow("Das PDF enthält keine Seiten.")
    expect(destroy).toHaveBeenCalledOnce()
  })

  it("rejects pages that cannot be converted to JPEG", async () => {
    const destroy = vi.fn().mockResolvedValue(undefined)
    vi.mocked(getDocument).mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        destroy,
        getPage: vi.fn().mockResolvedValue({
          getViewport: vi
            .fn()
            .mockImplementation(({ scale }: { scale: number }) => ({
              width: 900 * scale,
              height: 1200 * scale,
            })),
          render: vi.fn().mockReturnValue({ promise: Promise.resolve() }),
        }),
      }),
    } as never)
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      {} as CanvasRenderingContext2D
    )
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
      (callback) => callback(null)
    )

    await expect(
      renderReceiptPdfPages(
        new Blob(["pdf"], { type: "application/pdf" })
      )
    ).rejects.toThrow("Die PDF-Seite konnte nicht umgewandelt werden.")
    expect(destroy).toHaveBeenCalledOnce()
  })

  it("rejects PDFs with more than three pages and releases the document", async () => {
    const destroy = vi.fn().mockResolvedValue(undefined)
    vi.mocked(getDocument).mockReturnValue({
      promise: Promise.resolve({ numPages: 4, destroy }),
    } as never)

    await expect(
      renderReceiptPdfPages(
        new File(["pdf"], "receipt.pdf", { type: "application/pdf" })
      )
    ).rejects.toThrow(
      "PDF-Belege dürfen höchstens 3 Seiten haben. Bitte teile das PDF auf und versuche es erneut."
    )
    expect(destroy).toHaveBeenCalledOnce()
  })
})
