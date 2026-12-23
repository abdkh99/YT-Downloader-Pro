import { app } from 'electron'
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const logsDir = (): string => join(app.getPath('userData'), 'logs')

function write(level: string, scope: string, msg: string): void {
  try {
    mkdirSync(logsDir(), { recursive: true })
    const file = join(logsDir(), 'mediadock.log')
    try {
      if (statSync(file).size > 1_000_000) renameSync(file, join(logsDir(), 'mediadock.old.log'))
    } catch {
      /* no log yet */
    }
    appendFileSync(file, `${new Date().toISOString()} [${level}] [${scope}] ${msg}\n`)
  } catch {
    /* logging must never break the app */
  }
}

export const logInfo = (scope: string, msg: string): void => write('INFO', scope, msg)
export const logError = (scope: string, msg: string, err?: unknown): void =>
  write('ERROR', scope, err === undefined ? msg : `${msg} :: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`)
