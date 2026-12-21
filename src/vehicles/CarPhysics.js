/**
 * Realistic car physics model (pure, unit-testable):
 *  - Raycast suspension: spring + damper per wheel, ground contact load.
 *  - Drivetrain: engine torque curve, automatic gears, final drive,
 *    engine braking, aerodynamic drag and rolling resistance.
 *  - Centre of mass & weight transfer: longitudinal/lateral load transfer
 *    from acceleration, COM height and wheelbase/track; anti-roll bars.
 *  - Tyre grip: longitudinal/lateral forces clamped by the friction
 *    circle (mu * wheel load), so load transfer changes available grip.
 */
export const CAR = Object.freeze({
  mass: 1250, // kg
  wheelRadius: 0.36,
  wheelbase: 2.7,
  track: 1.9,
  comHeight: 0.52, // m above ground at rest
  frontWeightBias: 0.54,
  suspensionRestLength: 0.45,
  suspensionStiffness: 34000, // N/m per wheel
  suspensionDamping: 3400, // N·s/m per wheel
  antiRollStiffness: 9000, // N/m equivalent
  tyreMu: 1.65,
  lateralStiffness: 95000, // N per unit slip velocity ratio (planted, no slide)
  dragCoefficientArea: 0.68, // Cd * frontal area m²
  rollingResistance: 0.012,
  maxSteerAngle: 0.55, // rad at parking speed (~31 deg, tight turning radius)
  brakeForce: 14000, // N total
  gears: Object.freeze([3.4, 2.2, 1.55, 1.15, 0.88]),
  finalDrive: 3.7,
  reverseGear: 3.2,
  idleRpm: 900,
  redlineRpm: 6800,
});

/** Engine torque (Nm) at rpm: rises to a mid-range peak, falls to redline. */
export function engineTorque(rpm) {
  const t = Math.min(1, Math.max(0, (rpm - CAR.idleRpm) / (CAR.redlineRpm - CAR.idleRpm)));
  return 150 + 190 * Math.sin(Math.PI * Math.min(1, t * 1.12)) - 40 * t * t;
}

/** Choose gear + rpm for a road speed; returns drivetrain wheel force (N). */
export function drivetrainForce(speed, throttle, gear) {
  const wheelAngular = Math.abs(speed) / CAR.wheelRadius;
  let selected = gear;
  const rpmFor = (g) => Math.max(CAR.idleRpm,
    wheelAngular * CAR.gears[g] * CAR.finalDrive * 60 / (2 * Math.PI));
  while (selected < CAR.gears.length - 1 && rpmFor(selected) > 6200) selected++;
  while (selected > 0 && rpmFor(selected) < 2400) selected--;
  const rpm = Math.min(CAR.redlineRpm, rpmFor(selected));
  const wheelTorque = engineTorque(rpm) * CAR.gears[selected] * CAR.finalDrive * 0.88;
  return { force: throttle * wheelTorque / CAR.wheelRadius, gear: selected, rpm };
}

export function aeroDrag(speed) {
  return 0.5 * 1.225 * CAR.dragCoefficientArea * speed * Math.abs(speed);
}

export function rollingResistanceForce(speed, load) {
  return CAR.rollingResistance * load * Math.sign(speed);
}

/** Spring-damper suspension force for one wheel (never pulls down). */
export function suspensionForce(compression, compressionVelocity) {
  const force = CAR.suspensionStiffness * compression
    + CAR.suspensionDamping * compressionVelocity;
  return Math.max(0, force);
}

/**
 * Static + transferred wheel loads (N) for longitudinal/lateral accel.
 * Accelerating loads the rear axle; cornering loads the outside wheels.
 */
export function wheelLoads(longitudinalAccel, lateralAccel) {
  const weight = CAR.mass * 9.81;
  const frontStatic = weight * CAR.frontWeightBias / 2;
  const rearStatic = weight * (1 - CAR.frontWeightBias) / 2;
  const longTransfer = CAR.mass * longitudinalAccel * CAR.comHeight / CAR.wheelbase / 2;
  const latTransferFront = CAR.mass * lateralAccel * CAR.comHeight / CAR.track
    * CAR.frontWeightBias / 2;
  const latTransferRear = CAR.mass * lateralAccel * CAR.comHeight / CAR.track
    * (1 - CAR.frontWeightBias) / 2;
  return {
    frontLeft: Math.max(0, frontStatic - longTransfer - latTransferFront),
    frontRight: Math.max(0, frontStatic - longTransfer + latTransferFront),
    rearLeft: Math.max(0, rearStatic + longTransfer - latTransferRear),
    rearRight: Math.max(0, rearStatic + longTransfer + latTransferRear),
  };
}

/** Clamp combined tyre force to the friction circle mu*load. */
export function clampTyreForce(longitudinal, lateral, load, mu = CAR.tyreMu) {
  const max = mu * load;
  const magnitude = Math.hypot(longitudinal, lateral);
  if (magnitude <= max || magnitude === 0) return { longitudinal, lateral };
  const scale = max / magnitude;
  return { longitudinal: longitudinal * scale, lateral: lateral * scale };
}

/** Speed-sensitive steering: full lock parking, small angle at speed. */
export function maxSteerAtSpeed(speed) {
  return CAR.maxSteerAngle / (1 + Math.abs(speed) * 0.07);
}

/**
 * Surface grip model. Grass is looser than asphalt (lower mu, softer
 * lateral response, more rolling resistance) but must stay fully
 * drivable: off-road the drivetrain also sends torque to the front
 * wheels (AWD assist) so the car pulls itself over grass and kerbs
 * instead of bogging down with rear-wheel drive only.
 */
export const SURFACES = Object.freeze({
  road: Object.freeze({ mu: 1.65, lateralScale: 1, rollingScale: 1, frontDriveShare: 0, suspensionDampingScale: 1 }),
  grass: Object.freeze({ mu: 1.55, lateralScale: 1, rollingScale: 1.1, frontDriveShare: 0.35, suspensionDampingScale: 1.1 }), // marble pavement now
  underwater: Object.freeze({ mu: 0.95, lateralScale: 0.9, rollingScale: 1.4, frontDriveShare: 0.5, suspensionDampingScale: 1.5 }),
});
