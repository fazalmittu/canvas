// Result type for Canvas Tools API responses

export type Result<T, E = string> =
  | { status: 'ok'; result: T; docRevision: number }
  | { status: 'error'; error: E; docRevision: number }

export function ok<T>(result: T, docRevision: number): Result<T, never> {
  return { status: 'ok', result, docRevision }
}

export function err<E = string>(error: E, docRevision: number): Result<never, E> {
  return { status: 'error', error, docRevision }
}

export function isOk<T, E>(result: Result<T, E>): result is { status: 'ok'; result: T; docRevision: number } {
  return result.status === 'ok'
}

export function isErr<T, E>(result: Result<T, E>): result is { status: 'error'; error: E; docRevision: number } {
  return result.status === 'error'
}

export function unwrap<T, E>(result: Result<T, E>): T {
  if (isOk(result)) {
    return result.result
  }
  throw new Error(`Attempted to unwrap error result: ${String(result.error)}`)
}

export function unwrapOr<T, E>(result: Result<T, E>, defaultValue: T): T {
  if (isOk(result)) {
    return result.result
  }
  return defaultValue
}

