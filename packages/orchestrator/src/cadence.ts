import type { CadenceConfig } from '@canvas/shared'
import { createLogger, type Logger } from '@canvas/shared'

// ============================================================================
// Cadence Controller - Manages review timing
// ============================================================================

export class CadenceController {
  private config: CadenceConfig
  private logger: Logger
  private lastReviewAt: number = Date.now()
  private transactionsSinceReview: number = 0
  private iteration: number = 0

  constructor(config: CadenceConfig) {
    this.config = config
    this.logger = createLogger({ component: 'Cadence' })
  }

  // ============================================================================
  // Check if review is due
  // ============================================================================

  shouldReview(): boolean {
    const now = Date.now()

    // Check time-based trigger
    if (this.config.reviewEveryMs) {
      if (now - this.lastReviewAt >= this.config.reviewEveryMs) {
        this.logger.debug('Review triggered by time')
        return true
      }
    }

    // Check transaction-based trigger
    if (this.config.reviewEveryTx) {
      if (this.transactionsSinceReview >= this.config.reviewEveryTx) {
        this.logger.debug('Review triggered by transaction count')
        return true
      }
    }

    return false
  }

  // ============================================================================
  // Record activity
  // ============================================================================

  recordTransaction(): void {
    this.transactionsSinceReview++
  }

  recordReview(): void {
    this.lastReviewAt = Date.now()
    this.transactionsSinceReview = 0
    this.iteration++
    this.logger.info(`Review completed, iteration ${this.iteration}`)
  }

  // ============================================================================
  // Check limits
  // ============================================================================

  hasReachedMaxIterations(): boolean {
    return this.iteration >= this.config.maxIterations
  }

  hasReachedMaxTransactions(totalTx: number): boolean {
    return totalTx >= (this.config.maxTotalTx ?? Infinity)
  }

  shouldStop(totalTx: number): boolean {
    if (this.hasReachedMaxIterations()) {
      this.logger.warn('Max iterations reached')
      return true
    }
    if (this.hasReachedMaxTransactions(totalTx)) {
      this.logger.warn('Max transactions reached')
      return true
    }
    return false
  }

  // ============================================================================
  // Getters
  // ============================================================================

  getIteration(): number {
    return this.iteration
  }

  getTransactionsSinceReview(): number {
    return this.transactionsSinceReview
  }

  getConfig(): CadenceConfig {
    return { ...this.config }
  }
}

