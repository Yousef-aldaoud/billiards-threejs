export const GRAVITY = 9.81;

export const BALL = {
  MASS: 0.170,
  RADIUS: 0.028575,
  DIAMETER: 0.05715,
  inertia(radius = this.RADIUS, mass = this.MASS) {
    return (2 / 5) * mass * radius ** 2;
  }
};

// احتكاك على اللباد + مقاومة بسيطة في الهواء.
export const FRICTION = {
  KINETIC: 0.055,
  ROLLING: 0.0055,
  SPIN_DAMPING: 1.2,
  AIR_DRAG: 0.045,
  AIR_SPIN_DAMPING: 0.08
};

export const RESTITUTION = {
  BALL_BALL: 0.92,
  CUSHION: 0.84,
  TABLE: 0.24
};

// إعدادات ضربة القفز. القيم مقيدة حتى تبقى اللعبة مستقرة.
export const JUMP = {
  DEFAULT_ANGLE_DEG: 18,
  MIN_ANGLE_DEG: 8,
  MAX_ANGLE_DEG: 35,
  VERTICAL_IMPULSE_SCALE: 0.72,
  MIN_POWER_RATIO: 0.18,
  LANDING_STOP_SPEED: 0.20,
  GROUND_EPSILON: 0.0008,
  POCKET_MAX_HEIGHT_FACTOR: 1.45
};

export const TABLE = {
  WIDTH: 2.24,
  LENGTH: 1.12,
  HEIGHT: 0.05,
  BORDER: 0.12,
  RAIL_HEIGHT: 0.15,
  CUSHION_HEIGHT: 0.058,
  CUSHION_THICKNESS: 0.034,

  CORNER_POCKET_RADIUS: 0.100,
  SIDE_POCKET_RADIUS: 0.090,
  CORNER_OPENING: 0.195,
  SIDE_OPENING: 0.175
};

export const TIME = {
  DELTA: 1 / 60,
  FPS: 60
};

export const REST_THRESHOLD = {
  ENERGY: 0.00012,
  VELOCITY: 0.012,
  ANGULAR: 0.45,
  VERTICAL: 0.035
};

export const TEAMS = {
  solids: {
    key: 'solids',
    label: 'الفريق الذهبي',
    typeLabel: 'الكرات الكاملة',
    color: '#ffd166'
  },
  stripes: {
    key: 'stripes',
    label: 'الفريق الأزرق',
    typeLabel: 'الكرات المخططة',
    color: '#63b3ff'
  }
};

export const BALL_DATA = [
  { number: 1, color: '#f5c94f', team: 'solids', kind: 'solid' },
  { number: 2, color: '#2e63d8', team: 'solids', kind: 'solid' },
  { number: 3, color: '#d94147', team: 'solids', kind: 'solid' },
  { number: 4, color: '#7540b8', team: 'solids', kind: 'solid' },
  { number: 5, color: '#ed7c2e', team: 'solids', kind: 'solid' },
  { number: 6, color: '#249259', team: 'solids', kind: 'solid' },
  { number: 7, color: '#7e2830', team: 'solids', kind: 'solid' },
  { number: 8, color: '#121212', team: 'black', kind: 'black' },
  { number: 9, color: '#f5c94f', team: 'stripes', kind: 'stripe' },
  { number: 10, color: '#2e63d8', team: 'stripes', kind: 'stripe' },
  { number: 11, color: '#d94147', team: 'stripes', kind: 'stripe' },
  { number: 12, color: '#7540b8', team: 'stripes', kind: 'stripe' },
  { number: 13, color: '#ed7c2e', team: 'stripes', kind: 'stripe' },
  { number: 14, color: '#249259', team: 'stripes', kind: 'stripe' },
  { number: 15, color: '#7e2830', team: 'stripes', kind: 'stripe' }
];

export const SIZE_MULTIPLIERS = [
  0.88, 0.92, 0.96, 1.00, 1.04,
  1.08, 1.12, 1.00, 0.90, 0.94,
  0.98, 1.02, 1.06, 1.10, 1.14
];
