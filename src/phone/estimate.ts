/** Was über einen Wert schon vor der ersten Messung bekannt ist. */
export interface Prior {
  value: number
  /** So weit liegt er üblicherweise daneben. */
  deviation: number
  min?: number
  max?: number
}

/**
 * Schätzt mehrere Werte aus verrauschten Messungen, die von allen zugleich abhängen (Kalman-Filter).
 * Zu jedem Wert merkt er sich, wie unsicher er ist und wie er mit den anderen zusammenhängt. So
 * verändert eine Messung vor allem jene Werte, die noch unsicher sind.
 */
export class Estimate {
  readonly values: number[]
  private readonly covariance: number[][]
  private readonly priors: Prior[]

  constructor(priors: Prior[]) {
    this.priors = priors
    this.values = priors.map(({ value }) => value)
    this.covariance = priors.map(({ deviation }, i) =>
      priors.map((_, j) => (i === j ? deviation ** 2 : 0)),
    )
  }

  /** Setzt einen Wert auf den Anfang zurück, unabhängig von allen bisherigen Messungen. */
  reset(index: number): void {
    this.values[index] = this.priors[index].value
    this.scaleCovariance(index, 0)
    this.loosen(index, this.priors[index].deviation ** 2)
  }

  /** Macht einen Wert unsicherer, weil er sich seit der letzten Messung verändert haben kann. */
  loosen(index: number, variance: number): void {
    this.covariance[index][index] += variance
  }

  /**
   * Vergisst einen Teil dessen, was über einen Wert gelernt wurde (`share` von 0 bis 1). Er wandert zum
   * Anfangswert zurück und wird nie unsicherer als zu Beginn.
   */
  forget(index: number, share: number): void {
    const { value, deviation } = this.priors[index]
    this.values[index] += (value - this.values[index]) * share
    this.scaleCovariance(index, 1 - share)
    this.loosen(index, deviation ** 2 * (1 - (1 - share) ** 2))
  }

  /**
   * `measured` ist die Summe aller Werte mal ihre Gewichte, bis auf die Streuung `deviation`. Gibt zurück,
   * wie weit die Messung neben der Erwartung lag.
   */
  observe(weights: number[], measured: number, deviation: number): number {
    const error = this.update(weights, measured, deviation)
    this.priors.forEach(({ min = -Infinity, max = Infinity }, index) => {
      const value = this.values[index]
      if (value >= min && value <= max) return
      // Die Grenze wirkt wie eine genaue Messung, damit die anderen Werte dazu passen
      const variance = this.covariance[index][index]
      this.update(
        this.values.map((_, i) => (i === index ? 1 : 0)),
        value < min ? min : max,
        0,
      )
      this.loosen(index, variance)
    })
    return error
  }

  private update(weights: number[], measured: number, deviation: number): number {
    const { values, covariance } = this
    const dot = (row: number[]) => row.reduce((sum, value, i) => sum + value * weights[i], 0)
    const shared = covariance.map(dot)
    const variance = dot(shared) + deviation ** 2
    const error = measured - dot(values)
    for (let i = 0; i < values.length; i++) {
      values[i] += (shared[i] / variance) * error
      for (let j = 0; j < values.length; j++) covariance[i][j] -= (shared[i] * shared[j]) / variance
    }
    return error
  }

  private scaleCovariance(index: number, factor: number): void {
    for (const row of this.covariance) row[index] *= factor
    this.covariance[index] = this.covariance[index].map((value) => value * factor)
  }
}
