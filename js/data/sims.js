/**
 * SIMVERSE — Virtual Engineering Lab Station Registry (Window-Side Continuous Lab Counter)
 * Every station carries complete geometry, lighting, scroll, and camera metadata.
 */

export const SIMS = [
  {
    id: 'friction',
    index: '01',
    title: 'Coefficient of Friction',
    subject: 'Engineering Mechanics · Lab 01',
    group: 'Team Friction',
    status: 'live',
    modelFactory: 'createFrictionModel',
    tagline:
      'Vary ramp angle θ, surface material pairs, and normal load to observe static breakaway, kinetic equilibrium, and live force-vector resolution.',
    description:
      'Vary ramp angle θ, surface material pairs, and normal load to observe static breakaway, kinetic equilibrium, and live force-vector resolution.',
    url: 'https://frictions.vercel.app',
    accent: '#ff8a4c',
    accentHex: 0xff8a4c,
    stationPosition: [-3.28, 0.84, -2.05],
    counterPos: [-3.28, 0.84, -2.05],
    scrollJump: 0.40,
    scrollStop: 0.40,
    scrollRange: [0.34, 0.46],
    cameraPose: {
      pos: [-2.22, 1.18, -1.86],
      target: [-3.28, 0.99, -2.02],
      fov: 28,
    },
  },
  {
    id: 'restitution',
    index: '02',
    title: 'Coefficient of Restitution',
    subject: 'Engineering Mechanics · Lab 02',
    group: 'Team Restitution',
    status: 'live',
    modelFactory: 'createRestitutionModel',
    tagline:
      'Drop calibrated spheres onto interchangeable plates, track rebound heights hₙ against a brass scale, and solve e = √(h₁ / h₀).',
    description:
      'Drop calibrated spheres onto interchangeable plates, track rebound heights hₙ against a brass scale, and solve e = √(h₁ / h₀).',
    url: 'https://restitution-sim.vercel.app',
    accent: '#7cf5a8',
    accentHex: 0x7cf5a8,
    stationPosition: [-3.28, 0.84, -0.45],
    counterPos: [-3.28, 0.84, -0.45],
    scrollJump: 0.55,
    scrollStop: 0.55,
    scrollRange: [0.49, 0.61],
    cameraPose: {
      pos: [-2.12, 1.30, -0.24],
      target: [-3.28, 1.22, -0.42],
      fov: 30,
    },
  },
  {
    id: 'polygon',
    index: '03',
    title: 'Law of Polygon of Forces',
    subject: 'Engineering Mechanics · Lab 03',
    group: 'Pushkar · Mechanics_project',
    repoUrl: 'https://github.com/builtbypushkar/Mechanics_project',
    status: 'live',
    modelFactory: 'createPolygonForcesModel',
    tagline:
      'Configure concurrent coplanar forces around a 360° brass force table, balance the central equilibrium ring, and verify closed vector-polygon closure.',
    description:
      'Configure concurrent coplanar forces around a 360° brass force table, balance the central equilibrium ring, and verify closed vector-polygon closure.',
    url: 'https://law-of-polygon-forces.vercel.app',
    accent: '#ffd166',
    accentHex: 0xffd166,
    stationPosition: [-3.28, 0.84, 1.15],
    counterPos: [-3.28, 0.84, 1.15],
    scrollJump: 0.70,
    scrollStop: 0.70,
    scrollRange: [0.64, 0.76],
    cameraPose: {
      pos: [-2.22, 1.22, 1.34],
      target: [-3.28, 1.04, 1.18],
      fov: 28,
    },
  },
  {
    id: 'empty',
    index: '04',
    title: 'Your Project Here',
    subject: 'Open Lab Slot · Semester II',
    group: 'Open Contribution',
    status: 'open',
    modelFactory: 'createEmptyModel',
    tagline:
      'Built an interactive simulation for Mechanics, Fluids, Thermodynamics, or Circuits? Reserve this counter bay and plug your web app directly into SimVerse.',
    description:
      'Built an interactive simulation for Mechanics, Fluids, Thermodynamics, or Circuits? Reserve this counter bay and plug your web app directly into SimVerse.',
    url: null,
    accent: '#4cc9ff',
    accentHex: 0x4cc9ff,
    stationPosition: [-3.28, 0.84, 2.65],
    counterPos: [-3.28, 0.84, 2.65],
    scrollJump: 0.85,
    scrollStop: 0.85,
    scrollRange: [0.79, 0.91],
    cameraPose: {
      pos: [-2.24, 1.20, 2.84],
      target: [-3.28, 1.04, 2.68],
      fov: 28,
    },
  },
];
