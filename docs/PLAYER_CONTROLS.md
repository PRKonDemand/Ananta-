# ANANTA Player Controls and Vehicles

## Mobile exploration controls
- Left virtual joystick: walk in any direction relative to the camera.
- RUN: toggle continuous running; tap again to return to walking.
- Right half of the screen: swipe to orbit the third-person camera independently from movement.
- Two-finger pinch on the camera area: adjust follow-camera distance.
- JUMP: jump while on foot.
- ENTER BIKE / ENTER CAR: board a nearby vehicle.
- GAS / BRAKE: accelerate and slow/reverse while driving.
- EXIT: leave the current vehicle.

## Speed setting
The Settings gear opens a movement-speed multiplier. It starts at 1.0x and is clamped from 1.0x to 3.0x. It affects walking, running and vehicle maximum speed. The setting is session-local and returns to 1.0x on a fresh load.

## Desktop controls
- W/A/S/D or arrow keys: move / steer.
- Shift: run.
- Space: jump on foot, brake in a vehicle.
- E: enter or exit a nearby vehicle.
- Drag on the game view: rotate the camera.

## Character and vehicle implementation
The player uses a Rapier kinematic character controller and capsule collider. The controller resolves movement against world geometry, slides along obstacles, handles walkable slopes and supports a small autostep. The player avatar follows the physics body.

Two simple arcade vehicles are provided: a car and a motorbike. Both use kinematic bodies, collision-aware movement, acceleration, braking/reverse and steering. They are simplified prototypes, not full suspension or wheel-simulation systems.

Procedural buildings have matching static physics colliders so the player and vehicles cannot pass through their visible footprints.

## Verification still required
Run `npm test` and `npm run build`, then test the controls on a physical Android device. Tune touch target placement, camera sensitivity and vehicle handling based on real-device feedback.
