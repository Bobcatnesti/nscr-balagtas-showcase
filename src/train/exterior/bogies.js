/**
 * Bogie / underframe layout data collection.
 *
 * Real EM1000 cars ride on bolsterless bogies with ~2.5 m wheelbase.
 * Rather than hundreds of small meshes, every repeated part is pushed
 * as a transform entry into shared collector arrays; index.js turns
 * each array into a single InstancedMesh.
 *
 * Entry shape: { x, y, z, rx?, ry?, rz?, sx?, sy?, sz? }
 * All coordinates are in train-group space (car centre included).
 */

const BOGIE_CENTRES = [-6.2, 6.2];
const AXLE_OFFSETS = [-1.25, 1.25];
const WHEEL_R = 0.43;

function push(list, x, y, z, extra = {}) {
  list.push({ x, y, z, ...extra });
}

export function addBogies(collectors, carCentreX) {
  for (const bogieX of BOGIE_CENTRES) {
    const cx = carCentreX + bogieX;

    // Frame / bolster and sideframes.
    push(collectors.bogieFrames, cx, 0.62, 0);
    for (const s of [-1, 1]) {
      push(collectors.bogieSides, cx, 0.46, s * 0.99);
      // Air springs between frame and body.
      push(collectors.springs, cx - 0.8, 0.84, s * 0.55);
      push(collectors.springs, cx + 0.8, 0.84, s * 0.55);
      // Dampers, angled fore-aft at each end.
      push(collectors.dampers, cx - 1.05, 0.62, s * 0.92, { rz: 0.5 });
      push(collectors.dampers, cx + 1.05, 0.62, s * 0.92, { rz: -0.5 });
    }

    // Sand boxes ahead of the leading axle on each side.
    for (const s of [-1, 1]) {
      push(collectors.sandBoxes, cx - 1.62, 0.80, s * 0.72);
      push(collectors.sandBoxes, cx + 1.62, 0.80, s * 0.72);
    }

    for (const axleX of AXLE_OFFSETS) {
      const ax = cx + axleX;
      // One brake disc per axle, inboard, with its caliper astride the top.
      push(collectors.brakeDiscs, ax, WHEEL_R, 0);
      push(collectors.calipers, ax, 0.68, 0);
      for (const s of [-1, 1]) {
        push(collectors.wheels, ax, WHEEL_R, s * 0.74);
        // Spinning outer face (rotation applied in index.js update).
        push(collectors.wheelFaces, ax, WHEEL_R, s * 0.815, { side: s });
        push(collectors.hubs, ax, WHEEL_R, s * 0.80);
        push(collectors.axleBoxes, ax, WHEEL_R, s * 1.04);
        // Traction motor inboard, gearbox between motor and wheel.
        push(collectors.motors, ax, WHEEL_R, s * 0.42);
        push(collectors.gearboxes, ax, WHEEL_R, s * 0.62);
      }
    }
  }
}
