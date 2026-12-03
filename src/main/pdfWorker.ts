import { extractPdfFile } from '@pdf/extractPdf'
import { AppError, toAppError } from '@shared/errors'

let cancel = false

process.parentPort.on('message', (event) => {
  const data = event.data as { type?: string; inputPath?: string; outputPath?: string; pages?: number[] }
  if (!data || data.type === 'cancel') {
    cancel = true
    return
  }
  if (data.type !== 'extract' || !data.inputPath || !data.outputPath || !Array.isArray(data.pages)) return
  void run(data.inputPath, data.outputPath, data.pages)
})

async function run(inputPath: string, outputPath: string, pages: number[]): Promise<void> {
  try {
    const result = await extractPdfFile(inputPath, outputPath, pages, {
      shouldCancel: () => cancel,
      onProgress: (progress) => process.parentPort.postMessage({ type: 'progress', ...progress })
    })
    process.parentPort.postMessage({ type: 'done', pageCount: result.pageCount, bytes: result.bytes })
  } catch (error) {
    const appError = error instanceof AppError ? error : toAppError(error)
    process.parentPort.postMessage({ type: 'error', code: appError.code, message: appError.message })
  }
}
