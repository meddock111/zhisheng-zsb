import { app, desktopCapturer, dialog, ipcMain, shell } from 'electron'
import { spawn } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, join } from 'node:path'
import { IPC_CHANNELS as C } from '../shared/ipc'
import { isDifficulty, isQuestionType, isSubjectCode } from '../shared/catalog'
import type {
  AppInfo,
  BoardDocument,
  HeartbeatPayload,
  QuestionCreatePayload,
  ScreenshotResult,
  LearningProgress,
  SubjectCode
} from '../shared/types'
import { AppError, StudyRepository } from './repository'
import type { AiService } from './ai'
import type { CloudService } from './cloud'
import type { CollabService } from './collab'
import type {
  AiConfigInput,
  AiGradeRequest,
  AiPaperRequest,
  AiQuestionRequest,
  BoardAnswerReviewRequest,
  CloudConfigInput,
  ExamStartRequest,
  ImageAnswerCardInput,
  QuestionCreateInput,
  RealPaperAiAnalysisRequest,
  RealPaperResult,
  StudyImageAnalyzeRequest,
  UserTipInput
} from '../shared/types'

function requireString(value: unknown, label: string, max = 2000): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > max) {
    throw new AppError('INVALID_ARGUMENT', `${label}不合法`)
  }
  return value
}

function requireBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new AppError('INVALID_ARGUMENT', `${label}必须是布尔值`)
  return value
}

export function registerIpcHandlers(repo: StudyRepository, ai: AiService, cloud: CloudService, collab: CollabService): void {
  const handle = <T>(channel: string, handler: (...args: unknown[]) => T | Promise<T>): void => {
    ipcMain.handle(channel, async (_event, ...args: unknown[]) => {
      try {
        return await handler(...args)
      } catch (error) {
        if (error instanceof AppError) throw new Error(error.message)
        if (error instanceof Error) throw new Error(error.message || '本地操作失败')
        throw new Error('本地操作失败')
      }
    })
  }

  handle(C.overview, () => repo.getOverview())
  handle(C.saveLearningProgress, (progress) => repo.saveLearningProgress(progress as LearningProgress))

  handle(C.appInfo, (): AppInfo => ({
    name: '知升专升本',
    version: app.getVersion(),
    dataDir: repo.dataDir,
    dbPath: repo.dbPath,
    backupDir: repo.backupDir,
    schemaVersion: repo.schemaVersion,
    electronVersion: process.versions.electron,
    platform: process.platform
  }))

  handle(C.latestAttempt, () => repo.getLatestActiveAttempt())

  handle(C.startChapter, (subject, chapter, restart) => {
    if (!isSubjectCode(subject)) throw new AppError('INVALID_ARGUMENT', '科目不合法')
    return repo.startChapterAttempt(subject as SubjectCode, requireString(chapter, '章节', 80), requireBoolean(restart, '重新开始标记'))
  })

  handle(C.startPool, (mode, restart) => {
    if (mode !== 'wrong' && mode !== 'favorite') throw new AppError('INVALID_ARGUMENT', '练习类型不合法')
    return repo.startPoolAttempt(mode, requireBoolean(restart, '重新组卷标记'))
  })

  handle(C.saveAnswerDraft, (itemId, answer) => {
    return repo.saveAnswerDraft(requireString(itemId, '题目记录', 80), answer as never)
  })

  handle(C.submitAnswer, (itemId, answer) => {
    return repo.submitAnswer(requireString(itemId, '题目记录', 80), answer as never)
  })

  handle(C.saveBoard, (itemId, board) => {
    if (!board || typeof board !== 'object') throw new AppError('INVALID_BOARD', '画板数据不合法')
    return repo.saveBoard(requireString(itemId, '题目记录', 80), board as BoardDocument)
  })

  handle(C.heartbeat, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', '计时数据不合法')
    const p = payload as HeartbeatPayload
    return repo.heartbeat({
      attemptId: requireString(p.attemptId, '练习记录', 80),
      itemId: requireString(p.itemId, '题目记录', 80),
      deltaMs: Number(p.deltaMs)
    })
  })

  handle(C.toggleBookmark, (questionId) => repo.toggleBookmark(requireString(questionId, '题号', 80)))
  handle(C.toggleFlag, (questionId) => repo.toggleFlag(requireString(questionId, '题号', 80)))
  handle(C.getMarks, () => ({
    bookmarkedIds: repo.listBookmarkIds(),
    flaggedIds: repo.listFlaggedIds()
  }))
  handle(C.listWrong, () => repo.listWrongQuestions())
  handle(C.removeWrong, (questionId) => repo.removeWrongQuestion(requireString(questionId, '题号', 80)))
  handle(C.listFavorites, () => repo.listFavoriteQuestions())
  handle(C.listBank, () => repo.listBankQuestions())

  handle(C.createQuestion, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', '题目数据不合法')
    const candidate = payload as QuestionCreatePayload
    if (!candidate.input || typeof candidate.input !== 'object' || typeof candidate.publish !== 'boolean') {
      throw new AppError('INVALID_ARGUMENT', '题目数据不完整')
    }
    if (!isSubjectCode(candidate.input.subject) || !isQuestionType(candidate.input.type)) {
      throw new AppError('INVALID_ARGUMENT', '科目或题型不合法')
    }
    if (!isDifficulty(candidate.input.difficulty)) throw new AppError('INVALID_ARGUMENT', '难度必须是 1–5 的整数')
    return repo.createQuestion(candidate)
  })

  handle(C.publishQuestion, (questionId) => repo.publishQuestion(requireString(questionId, '题号', 80)))
  handle(C.deleteDraft, (questionId) => repo.deleteDraftQuestion(requireString(questionId, '题号', 80)))
  handle(C.approvePending, (questionId, note) => {
    return repo.approvePendingQuestion(
      requireString(questionId, '题号', 80),
      typeof note === 'string' ? note.trim().slice(0, 500) || undefined : undefined
    )
  })

  handle(C.aiGetConfig, () => ai.getConfigView())
  handle(C.aiSaveConfig, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', 'AI 配置不合法')
    return ai.saveConfig(payload as AiConfigInput)
  })
  handle(C.aiTest, () => ai.testConnection())
  handle(C.aiGenerateQuestions, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', 'AI 出题参数不合法')
    return ai.generateQuestions(payload as AiQuestionRequest)
  })
  handle(C.aiGeneratePaper, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', 'AI 整套出卷参数不合法')
    return ai.generateAiPaper(payload as AiPaperRequest)
  })
  handle(C.aiGetExplanation, (itemId) => ai.getExplanation(requireString(itemId, '题目记录', 80)))
  handle(C.aiExplainWrong, (itemId) => ai.explainWrongAnswer(requireString(itemId, '题目记录', 80)))
  handle(C.aiGetChoiceOptionAnalysis, (questionId) => ai.getChoiceOptionAnalysis(requireString(questionId, '题号', 80)))
  handle(C.aiGenerateChoiceOptionAnalysis, (questionId) => ai.generateChoiceOptionAnalysis(requireString(questionId, '题号', 80)))
  handle(C.aiRealPaperExplain, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', '真题 AI 解析参数不合法')
    return ai.explainRealPaperQuestion(payload as RealPaperAiAnalysisRequest)
  })
  handle(C.aiReviewBoardAnswer, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', '画板答案审核参数不合法')
    return ai.reviewBoardAnswer(payload as BoardAnswerReviewRequest)
  })
  handle(C.aiGetBoardAnswerReview, (contextKey) =>
    ai.getBoardAnswerReview(requireString(contextKey, '画板答案上下文', 240))
  )
  handle(C.aiTestVision, () => ai.testVisionConnection())
  handle(C.aiAnalyzeStudyImage, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', '图片识别参数不合法')
    return ai.analyzeStudyImage(payload as StudyImageAnalyzeRequest)
  })
  handle(C.userTipList, () => repo.listUserTips())
  handle(C.userTipSave, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', '技巧内容不合法')
    return repo.saveUserTip(payload as UserTipInput)
  })
  handle(C.userTipDelete, (tipId) => repo.deleteUserTip(requireString(tipId, '技巧编号', 100)))
  handle(C.imageAnswerCardList, () => repo.listImageAnswerCards())
  handle(C.imageAnswerCardSave, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', '答案卡内容不合法')
    return repo.saveImageAnswerCard(payload as ImageAnswerCardInput)
  })
  handle(C.imageAnswerCardDelete, (cardId) => repo.deleteImageAnswerCard(requireString(cardId, '答案卡编号', 100)))
  handle(C.reviewSummary, () => repo.getReviewSummary())
  handle(C.startReview, (restart) => repo.startReviewAttempt(requireBoolean(restart, '重新组卷标记')))
  handle(C.studyStats, () => repo.getStudyStats())
  handle(C.startExam, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', '考试参数不合法')
    return repo.startExamAttempt(payload as ExamStartRequest)
  })
  handle(C.finishExam, (attemptId, autoSubmitted) =>
    repo.finishExamAttempt(
      requireString(attemptId, '考试记录', 80),
      autoSubmitted === undefined ? false : requireBoolean(autoSubmitted, '自动交卷标记')
    )
  )
  handle(C.importBatch, (inputs) => {
    if (!Array.isArray(inputs) || inputs.length > 2000) {
      throw new AppError('INVALID_ARGUMENT', '批量导入必须是最多 2000 道题的数组')
    }
    return repo.importQuestionsBatch(inputs as QuestionCreateInput[])
  })
  handle(C.aiGradeWork, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', 'AI 批改参数不合法')
    return ai.gradeWork(payload as AiGradeRequest)
  })
  handle(C.aiListGrades, () => ai.listGrades(20))
  handle(C.cloudGetConfig, () => cloud.getConfigView())
  handle(C.cloudSaveConfig, (payload) => {
    if (!payload || typeof payload !== 'object') throw new AppError('INVALID_ARGUMENT', '云同步配置不合法')
    return cloud.saveConfig(payload as CloudConfigInput)
  })
  handle(C.cloudUpload, () => cloud.uploadBackup())
  handle(C.cloudDownload, () => cloud.downloadBackup())
  handle(C.mobileSnapshot, () => repo.getMobileSnapshotJson())
  handle(C.mobileSnapshotImport, (json) => repo.importMobileSnapshotJson(requireString(json, '手机快照', 20_000_000)))
  handle(C.collabStartHost, (board, title) =>
    collab.startHost(board as never, typeof title === 'string' ? title : '协作白板')
  )
  handle(C.collabStopHost, () => collab.stopHost())
  handle(C.collabHostPublish, (board) => collab.hostPublish(board as never))
  handle(C.collabJoin, (url, code) => collab.join(requireString(url, '协作地址', 500), requireString(code, '房间码', 32)))
  handle(C.collabPoll, () => collab.poll())
  handle(C.collabSend, (board) => collab.send(board as never))
  handle(C.collabLeave, () => collab.leave())
  handle(C.realPaperList, () => repo.listRealPapers())
  handle(C.realPaperImport, (input) => repo.importRealPaper(input))
  handle(C.realPaperDelete, (paperId) => repo.deleteRealPaper(requireString(paperId, '试卷编号', 80)))
  handle(C.realPaperSaveAttempt, (paperId, result) => {
    if (!result || typeof result !== 'object') throw new AppError('INVALID_ARGUMENT', '真题卷成绩数据不合法')
    return repo.saveRealPaperAttempt(requireString(paperId, '试卷编号', 80), result as RealPaperResult)
  })
  handle(C.realPaperListAttempts, (paperId) =>
    repo.listRealPaperAttempts(paperId === undefined ? undefined : requireString(paperId, '试卷编号', 80))
  )
  handle(C.openExternal, async (rawUrl) => {
    const url = requireString(rawUrl, '外部链接', 500)
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      throw new AppError('INVALID_ARGUMENT', '外部链接格式不正确')
    }
    const host = parsed.hostname.toLowerCase()
    if (!['https:', 'http:'].includes(parsed.protocol) || !(host === 'bilibili.com' || host.endsWith('.bilibili.com') || host === 'b23.tv')) {
      throw new AppError('INVALID_ARGUMENT', '仅允许打开哔哩哔哩链接')
    }
    await shell.openExternal(parsed.toString())
    return true
  })

  handle(C.speakWord, async (rawText, rawAccent) => {
    const text = requireString(rawText, '朗读单词', 48)
    if (!/^[A-Za-z][A-Za-z-]{0,47}$/.test(text)) throw new AppError('INVALID_ARGUMENT', '朗读文本只能是英语单词')
    if (process.platform !== 'win32') return false
    const accent = rawAccent === 'uk' ? 'uk' : 'us'
    const culture = accent === 'uk' ? 'en-GB' : 'en-US'
    // Windows SAPI is available in packaged Electron even when Chromium's
    // speechSynthesis reports no voices. The child is detached so the IPC call
    // returns immediately while the word is spoken.
    const script = [
      'Add-Type -AssemblyName System.Speech',
      '$ErrorActionPreference = "Stop"',
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
      `$voice = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like '${culture}*' } | Select-Object -First 1`,
      'if (-not $voice) { $voice = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like "en-*" } | Select-Object -First 1 }',
      'if (-not $voice) { exit 2 }',
      '$s.SelectVoice($voice.VoiceInfo.Name)',
      '$s.Rate = -1',
      `$s.Speak('${text}')`,
      '$s.Dispose()'
    ].join('\n')
    try {
      return await new Promise<boolean>((resolve) => {
        const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, stdio: 'ignore' })
        child.once('error', () => resolve(false))
        child.once('exit', (code) => resolve(code === 0))
      })
    } catch {
      return false
    }
  })

  handle(C.openRealExamSource, async (rawFileName) => {
    const fileName = requireString(rawFileName, '真题原卷文件名', 120)
    if (!/^\d+_\d+\.pdf$/.test(fileName)) throw new AppError('INVALID_ARGUMENT', '真题原卷文件名不合法')
    const base = app.isPackaged ? join(process.resourcesPath, 'real-exam-pdfs') : join(app.getAppPath(), 'data', 'real-exam-pdfs')
    const target = join(base, fileName)
    if (!existsSync(target)) throw new AppError('REAL_EXAM_PDF_NOT_FOUND', '未找到该真题原卷 PDF')
    const error = await shell.openPath(target)
    if (error) throw new AppError('OPEN_REAL_EXAM_PDF_FAILED', error)
    return true
  })

  handle(C.openDataDir, async () => {
    const result = await shell.openPath(repo.dataDir)
    if (result) throw new AppError('OPEN_DIR_FAILED', result)
  })

  handle(C.backupNow, () => {
    const path = repo.backupNow()
    repo.pruneBackups(14)
    return { path }
  })

  handle(C.captureScreen, async (): Promise<ScreenshotResult> => {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1200 }
    })
    const source = sources.find((item) => item.display_id) ?? sources[0]
    if (!source) throw new AppError('NO_SCREEN', '未找到可截取的屏幕')
    const thumbnail = source.thumbnail
    const size = thumbnail.getSize()
    if (!size.width || !size.height) throw new AppError('CAPTURE_FAILED', '截取屏幕失败，请检查系统录屏权限')
    const largestSide = Math.max(size.width, size.height)
    const normalized = largestSide > 1920 ? thumbnail.resize({ width: 1920, height: Math.round(size.height * 1920 / size.width) }) : thumbnail
    const bytes = normalized.toJPEG(88)
    const finalSize = normalized.getSize()
    return {
      dataUrl: `data:image/jpeg;base64,${bytes.toString('base64')}`,
      width: finalSize.width,
      height: finalSize.height
    }
  })

  handle(C.saveExport, async (suggestedName, dataUrl) => {
    const rawName = requireString(suggestedName, '文件名', 160).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim()
    if (typeof dataUrl !== 'string' || dataUrl.length > 90 * 1024 * 1024) {
      throw new AppError('INVALID_EXPORT', '导出数据不合法或过大')
    }
    const match = /^data:(image\/png|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
    if (!match) throw new AppError('INVALID_EXPORT', '仅支持导出 PNG 或 PDF')
    const extension = match[1] === 'image/png' ? '.png' : '.pdf'
    let fileName = rawName || `知升画板${extension}`
    if (extname(fileName).toLowerCase() !== extension) fileName += extension
    const result = await dialog.showSaveDialog({
      title: '导出画板',
      defaultPath: join(app.getPath('documents'), fileName),
      filters: [
        {
          name: extension === '.png' ? 'PNG 图片' : 'PDF 文档',
          extensions: [extension.slice(1)]
        }
      ]
    })
    if (result.canceled || !result.filePath) return { canceled: true }
    let target = result.filePath
    if (extname(target).toLowerCase() !== extension) target += extension
    const bytes = Buffer.from(match[2], 'base64')
    await writeFile(target, bytes)
    return { canceled: false, path: target }
  })
}
