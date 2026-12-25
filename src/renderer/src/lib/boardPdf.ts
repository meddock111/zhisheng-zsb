import { jsPDF } from 'jspdf'

function bytesToBase64(bytes: Uint8Array): string {
  const chunk = 0x8000
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk))
  }
  return btoa(binary)
}

export function pngToPdfDataUrl(pngDataUrl: string, pixelWidth: number, pixelHeight: number): string {
  const orientation = pixelWidth >= pixelHeight ? 'landscape' : 'portrait'
  const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 10
  const availableWidth = pageWidth - margin * 2
  const availableHeight = pageHeight - margin * 2
  const scale = Math.min(availableWidth / pixelWidth, availableHeight / pixelHeight)
  const width = pixelWidth * scale
  const height = pixelHeight * scale
  const x = (pageWidth - width) / 2
  const y = (pageHeight - height) / 2
  pdf.addImage(pngDataUrl, 'PNG', x, y, width, height, undefined, 'FAST')
  const buffer = pdf.output('arraybuffer') as ArrayBuffer
  return `data:application/pdf;base64,${bytesToBase64(new Uint8Array(buffer))}`
}
