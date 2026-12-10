export interface Point {
  x: number
  y: number
}

/** Coordinates are normalised against the unmirrored source frame. */
export interface ROI extends Point {
  width: number
  height: number
}

export type Hand = readonly Point[]
