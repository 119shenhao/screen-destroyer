// Seconds are simulation time. Geometry distances use the existing 390-wide
// material space; emergence travel is relative to the actual insect size.
export const infestationConfig = {
  cleanupFrom: .9,
  initialBands: [4, 0],
  first: { delay: [.5, 1], count: [1, 2], holeRadius: 11 },
  rescue: { delay: [.5, 1], count: [1, 2] },
  stages: [
    { from: 0, interval: [3, 5], count: [1, 2], waterline: 10 },
    { from: .1, interval: [2, 3], count: [1, 3], waterline: 20 },
    { from: .3, interval: [1, 2], count: [2, 4], waterline: 35, wave: { interval: [20, 30], count: [8, 12] } },
    { from: .5, interval: [.8, 1.5], count: [2, 5], waterline: 50, wave: { interval: [15, 25], count: [10, 20] } },
    { from: .7, interval: [.5, 1], count: [3, 6], waterline: 70, wave: { interval: [10, 20], count: [15, 30] } },
    { from: .9, interval: [.3, .8], count: [4, 8], waterline: 105, wave: { interval: [5, 10], count: [20, 40] } },
  ],
  holeRate: { perExtraHole: .1, max: 1.5 },
  waveDuration: [1, 3],
  sizes: [
    { from: 0, weights: [.8, .18, .02] },
    { from: .1, weights: [.5, .35, .15] },
    { from: .7, weights: [.3, .4, .3] },
  ],
  sizeBands: [[0, 1], [2, 3], [4]],
  minimumWidths: [6, 9, 12, 15, 18],
  growth: {
    enabled:true, cap:5, concurrent:2, startInterval:[5,8], step:1, stages:[[15,25],[20,30],[25,35],[35,45]],
    action:[2,4], retry:2, attempts:48, beats:5, clearance:.6, facets:28, rim:1.22,
    compression:.16, struggleHz:3.2, push:.052, twist:.14, reveal:.27, debris:.42, gain:.48, strainGain:.23, finalGain:.62,
  },
  nestFrom: .7,
  outlet: { recentPenalty: .28, recentSeconds: 1.6, minRepeatDistance: 16, aimSpread: .32, aimDistance: 18, segmentLength: 8, samples: 6 },
  escape: {
    chance: { normal: .075, scared: .25, light: .35, severe: .55, burning: .15 },
    decision: [1.6, 3.8], alarmCooldown: 1.2, retry: .6, cooldown: [3, 5], hidden: [3, 10],
    share: .25, minSurface: 1, severeCapacity: .6, severeDose: .8,
    radius: 210, distanceBias: 42, crowdPenalty: .18, originalChance: .45,
    bodyWidth: .39, clearance: .8, turnRate: 10, reach: 1, alignment: .07,
    duration: [.4, .9], tail: .76, speedReference: 115, sizeReference: 50,
    forcedSpread: 2.5, forcedSpacing: .12, fan: 2.4,
  },
  emergence: { duration: [.4, .9], panic: 3.6 },
} as const;
