export interface Point {
  x: number
  y: number
}

/** Source-space polygon plus the bounding box of its visible portion. */
export interface ROI extends Point {
  shape: 'triangle' | 'quad' | 'hourglass'
  width: number
  height: number
  readonly vertices: readonly Point[]
}

export interface Landmark extends Point {
  z?: number
}

export type Hand = readonly Landmark[]
