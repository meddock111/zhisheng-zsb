import { describe, expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { IMPORT_TEMPLATE_TEXT, IMPORT_XLSX_HEADERS, parseImportFile, parseTextQuestionTemplate } from '../src/renderer/src/lib/bulkImport'

function xml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function colLetter(index: number): string {
  let value = index + 1
  let result = ''
  while (value > 0) {
    const remainder = (value - 1) % 26
    result = String.fromCharCode(65 + remainder) + result
    value = Math.floor((value - 1) / 26)
  }
  return result
}

describe('批量导入（Markdown / LaTeX / DOCX 共用文本模板）', () => {
  it('能解析内置模板的两道题并通过校验', () => {
    const records = parseTextQuestionTemplate(IMPORT_TEMPLATE_TEXT)
    expect(records).toHaveLength(2)
    expect(records[0].subject).toBe('math')
    expect(records[0].optionA).toContain('$y=2x-1$')
    expect(records[0]['解析2']).toContain('点斜式')
    const preview = parseImportFile('sample.md', new TextEncoder().encode(IMPORT_TEMPLATE_TEXT))
    expect(preview.total).toBe(2)
    expect(preview.inputs).toHaveLength(2)
    expect(preview.errors).toEqual([])
    expect(preview.inputs[0].source.type).toBe('user_import')
    expect(preview.inputs[0].copyright.status).toBe('authorized')
    expect(preview.inputs[1].type).toBe('fill_blank')
    expect(preview.inputs[1].answer).toBe('ask')
  })

  it('报告缺字段/非法题型，不把坏题放进可导入列表', () => {
    const text = '@科目: 错误科目\n@章节: X\n@题型: 选择题\n@题干: 一道坏题\n@答案: A\n'
    const preview = parseImportFile('broken.tex', new TextEncoder().encode(text))
    expect(preview.total).toBe(1)
    expect(preview.inputs).toHaveLength(0)
    expect(preview.errors).toHaveLength(1)
    expect(preview.errors[0].message).toContain('科目')
  })

  it('解析最小 XLSX 工作簿（inlineStr）与 DOCX 段落', () => {
    const values = [
      'math',
      '导入解析测试章节',
      '导入解析知识点',
      'single_choice',
      '1',
      '曲线 y=x^2 在 x=1 处的切线斜率是（　）。',
      '1',
      '2',
      '0',
      '-1',
      'B',
      '先求导：y\'=2x。',
      '代入 x=1，斜率为 2。',
      '误把 x=1 代入原函数。',
      '把函数值当成斜率。',
      '导数、切线',
      '先求导再代横坐标。',
      '',
      ''
    ]
    const cell = (row: number, index: number, value: string): string =>
      `<c r="${colLetter(index)}${row}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`
    const rows = [
      `<row r="1">${IMPORT_XLSX_HEADERS.map((header, index) => cell(1, index, header)).join('')}</row>`,
      `<row r="2">${values.map((value, index) => cell(2, index, value)).join('')}</row>`
    ].join('')
    const xlsx = zipSync({ 'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${rows}</sheetData></worksheet>`) })
    const preview = parseImportFile('questions.xlsx', xlsx)
    expect(preview.total).toBe(1)
    expect(preview.inputs).toHaveLength(1)
    expect(preview.errors).toEqual([])
    expect(preview.inputs[0].answer).toBe('B')

    const lines = [
      '@科目: computer',
      '@章节: DOCX 解析测试章节',
      '@知识点: DOCX 知识点',
      '@题型: true_false',
      '@难度: 1',
      '@题干: DOCX 导入测试题干。',
      '@答案: true',
      '@解析1: 第一步解析。',
      '@解析2: 第二步解析。',
      '@常见错误1: 常见错误一。',
      '@常见错误2: 常见错误二。',
      '@错因标签: 导入, 测试',
      '@修改方法: 按步骤订正。'
    ]
    const paragraphs = lines.map((line) => `<w:p><w:r><w:t>${xml(line)}</w:t></w:r></w:p>`).join('')
    const docx = zipSync({ 'word/document.xml': strToU8(`<w:document><w:body>${paragraphs}</w:body></w:document>`) })
    const docxPreview = parseImportFile('questions.docx', docx)
    expect(docxPreview.total).toBe(1)
    expect(docxPreview.inputs).toHaveLength(1)
    expect(docxPreview.errors).toEqual([])
    expect(docxPreview.inputs[0].type).toBe('true_false')
  })
})
