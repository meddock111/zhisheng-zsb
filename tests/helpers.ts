import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import seedJson from '../data/question-bank.json'
import type { SeedBank } from '../src/shared/types'
import { StudyRepository, AppError } from '../src/main/repository'

export const seedBank = seedJson as unknown as SeedBank

export interface TestContext {
  dir: string
  dbPath: string
  repo: StudyRepository
  cleanup: () => void
  reopen: () => StudyRepository
}

export function createTestRepository(withSeed = true): TestContext {
  const dir = mkdtempSync(join(tmpdir(), 'zhisheng-test-'))
  const dbPath = join(dir, 'study.db')
  const context: TestContext = {
    dir,
    dbPath,
    repo: new StudyRepository(dbPath),
    cleanup: () => {
      try {
        context.repo.close()
      } catch {
        // Already closed.
      }
      rmSync(dir, { recursive: true, force: true })
    },
    reopen: () => {
      context.repo = new StudyRepository(dbPath)
      return context.repo
    }
  }
  if (withSeed) context.repo.ensureSeed(seedBank)
  return context
}

export function expectAppError(fn: () => unknown, code: string): AppError {
  try {
    fn()
  } catch (error) {
    if (error instanceof AppError && error.code === code) return error
    throw error
  }
  throw new Error(`Expected AppError(${code}) but no error was thrown`)
}

export async function expectRejectedCode(promise: Promise<unknown>, code: string): Promise<AppError> {
  try {
    await promise
  } catch (error) {
    if (error instanceof AppError && error.code === code) return error
    throw error
  }
  throw new Error(`Expected rejection with ${code}`)
}
