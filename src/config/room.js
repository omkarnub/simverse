/**
 * Authentic Japanese / Anime Classroom dimensions (in meters)
 * Left wall  (X = -4.1): Deep recessed sunlit windows, billowing sheer curtains, exterior balcony & trees
 * Right wall (X = +4.1): Corridor sliding wooden doors, upper transom windows, low student cubbies, AC
 * Front wall (Z = -4.8): Raised wooden stage, wide greenboard, flanking notice boards, podium, PA speaker, clock
 * Back wall  (Z = +4.8): Wainscoting, back cubbies, fire extinguisher
 */
export const ROOM = {
  width: 8.2,
  length: 9.6,
  height: 3.15,
  halfW: 4.1,
  halfL: 4.8,
  wainscotH: 0.92,
  stageH: 0.14,
  stageDepth: 1.55,
  windowSillY: 0.90,
  windowTopY: 2.74,
  deskHeight: 0.72,
};

/**
 * 4 columns x 4 rows = 16 student desks.
 * Columns leave a sunlit left window aisle, natural center aisle, and right corridor walkway.
 */
export const DESK_COLS = [-2.42, -0.92, 0.72, 2.22];
export const DESK_ROWS = [-1.85, -0.52, 0.82, 2.15];

/**
 * Helper to get world [x, z] for a desk at (row, col).
 */
export function getDeskPosition(row, col) {
  return [DESK_COLS[col], DESK_ROWS[row]];
}

export const CAMERA_VIEWS = {
  entrance: {
    id: 'entrance',
    label: 'Classroom',
    position: [2.42, 1.54, 3.88],
    target: [-0.88, 1.16, -2.55],
    fov: 45,
  },
  aisle: {
    id: 'aisle',
    label: 'Center Aisle',
    position: [0.02, 1.46, 3.25],
    target: [-0.15, 1.15, -3.2],
    fov: 44,
  },
  window: {
    id: 'window',
    label: 'Sunlit Desks',
    position: [1.15, 1.38, 2.05],
    target: [-3.45, 1.28, -0.45],
    fov: 44,
  },
  board: {
    id: 'board',
    label: 'Chalkboard',
    position: [0.0, 1.56, -0.15],
    target: [0.0, 1.52, -4.75],
    fov: 44,
  },
  explore: {
    id: 'explore',
    label: 'Free Explore',
    position: [2.65, 1.68, 3.72],
    target: [-0.55, 1.08, -0.85],
    fov: 47,
  },
};
