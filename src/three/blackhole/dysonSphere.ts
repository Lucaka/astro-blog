import * as THREE from "three";
import { createGlowSpriteTexture } from "./particleTexture";
import { createPointSpriteMaterial } from "./pointSpriteMaterial";

export const DYSON_CHARGE_TARGET = 5;

export interface DysonSphere {
  group: THREE.Group;
  /** Invisible hit discs; slightly larger than the visible plates. */
  pickables: THREE.Mesh[];
  update: (orbitDt: number, realDt: number, reducedMotion: boolean) => void;
  setCoarsePointer: (coarse: boolean) => void;
  hoverPlate: (index: number | null) => void;
  plateIndexFromObject: (object: THREE.Object3D) => number;
  isCharged: (index: number) => boolean;
  chargedCount: () => number;
  isComplete: () => boolean;
  /**
   * Charge an uncharged plate. Returns whether the plate newly charged and
   * the count afterward. Already-charged plates are left unchanged.
   */
  chargePlate: (index: number) => { charged: boolean; count: number };
  pulseCharged: () => void;
  reset: () => void;
}

const RING_COLOR = new THREE.Color(0x88ccff);
const COOL_FILL = new THREE.Color(0x88ccff);
const COOL_BORDER = new THREE.Color(0xaaddff);
const WARM_FILL = new THREE.Color(0xffd699);
const WARM_BORDER = new THREE.Color(0xfff2d6);
const DEG = Math.PI / 180;
const LOCAL_Y = new THREE.Vector3(0, 1, 0);
const PLATE_Z = new THREE.Vector3(0, 0, 1);
const DISK_HARVEST_RADIUS = 8.2;
const TILT_RAD = 0.32;
const HIT_SCALE_FINE = 1.28;
const HIT_SCALE_COARSE = 1.85;
const HARVEST_PARTICLES = 14;

interface PlateState {
  g: THREE.Group;
  fill: THREE.MeshBasicMaterial;
  border: THREE.LineBasicMaterial;
  hit: THREE.Mesh;
  theta: number;
  phi: number;
  phiSpeed: number;
  charged: boolean;
  chargeMix: number;
  hoverMix: number;
  beam: THREE.Line;
  beamMat: THREE.LineBasicMaterial;
  harvestPts: THREE.Points;
  harvestPos: Float32Array;
}

// Particles laid out in the local XZ plane — the caller tilts the group
function makeRingGroup(radius: number, count: number): THREE.Group {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const phi = (i / count) * Math.PI * 2;
    const dr = (Math.random() - 0.5) * 0.15;
    const dy = (Math.random() - 0.5) * 0.15;

    positions[i * 3] = (radius + dr) * Math.cos(phi);
    positions[i * 3 + 1] = dy;
    positions[i * 3 + 2] = (radius + dr) * Math.sin(phi);

    const brightness = 0.35 + Math.random() * 0.45;
    colors[i * 3] = RING_COLOR.r * brightness;
    colors[i * 3 + 1] = RING_COLOR.g * brightness;
    colors[i * 3 + 2] = RING_COLOR.b * brightness;
    sizes[i] = 0.05 + Math.random() * 0.1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

  const pts = new THREE.Points(
    geo,
    createPointSpriteMaterial(createGlowSpriteTexture()),
  );
  pts.frustumCulled = false;

  const g = new THREE.Group();
  g.add(pts);
  return g;
}

function makeHarvestBeam(): {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  pts: THREE.Points;
  positions: Float32Array;
} {
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(6), 3),
  );
  const mat = new THREE.LineBasicMaterial({
    color: 0xffe6b8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const line = new THREE.Line(lineGeo, mat);
  line.frustumCulled = false;
  line.visible = false;

  const positions = new Float32Array(HARVEST_PARTICLES * 3);
  const colors = new Float32Array(HARVEST_PARTICLES * 3);
  const sizes = new Float32Array(HARVEST_PARTICLES);
  for (let i = 0; i < HARVEST_PARTICLES; i++) {
    colors[i * 3] = 1;
    colors[i * 3 + 1] = 0.86;
    colors[i * 3 + 2] = 0.62;
    sizes[i] = 0.07 + (i % 3) * 0.02;
  }
  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  ptGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  ptGeo.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  const pts = new THREE.Points(
    ptGeo,
    createPointSpriteMaterial(createGlowSpriteTexture()),
  );
  pts.frustumCulled = false;
  pts.visible = false;

  return { line, mat, pts, positions };
}

// Flat polygon panel: faint fill + bright border outline + invisible hit disc
function makePlate(
  sides: number,
  size: number,
  index: number,
): {
  g: THREE.Group;
  fill: THREE.MeshBasicMaterial;
  border: THREE.LineBasicMaterial;
  hit: THREE.Mesh;
} {
  const g = new THREE.Group();

  const fill = new THREE.MeshBasicMaterial({
    color: 0x88ccff,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  g.add(new THREE.Mesh(new THREE.CircleGeometry(size, sides), fill));

  const borderPts: THREE.Vector3[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    borderPts.push(
      new THREE.Vector3(size * Math.cos(a), size * Math.sin(a), 0),
    );
  }
  const border = new THREE.LineBasicMaterial({
    color: 0xaaddff,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  g.add(
    new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(borderPts),
      border,
    ),
  );

  const hit = new THREE.Mesh(
    new THREE.CircleGeometry(size, Math.max(sides, 16)),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      colorWrite: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  hit.scale.setScalar(HIT_SCALE_FINE);
  hit.userData.plateIndex = index;
  g.add(hit);

  return { g, fill, border, hit };
}

export function createDysonSphere(): DysonSphere {
  const radius = 14;
  const group = new THREE.Group();

  // --- Two crossing rings, 60° apart ---
  // Ring 1: tilted 45° around X-axis
  const ring1 = makeRingGroup(radius, 1400);
  ring1.setRotationFromAxisAngle(new THREE.Vector3(1, 0, 0), 45 * DEG);
  group.add(ring1);

  // Ring 2: tilted 45° around Z-axis — cross angle ≈ 60°
  const ring2 = makeRingGroup(radius, 1400);
  ring2.setRotationFromAxisAngle(new THREE.Vector3(0, 0, 1), -45 * DEG);
  group.add(ring2);

  // Each ring spins around its own local normal (local Y = plane normal)
  const qSpin1 = new THREE.Quaternion();
  const qSpin2 = new THREE.Quaternion();

  // --- Energy beams: sparse particle chains toward the black hole ---
  const beamPhis = [0.4, 1.8, 3.3, 4.9];
  const beamPerBeam = 22;
  const totalBeam = beamPhis.length * beamPerBeam;
  const bPos = new Float32Array(totalBeam * 3);
  const bColor = new Float32Array(totalBeam * 3);
  const bSize = new Float32Array(totalBeam);

  let bi = 0;
  for (const phi of beamPhis) {
    const theta = Math.PI / 2 + (Math.random() - 0.5) * 0.35;
    const st = Math.sin(theta);
    const ct = Math.cos(theta);
    const sx = radius * st * Math.cos(phi);
    const sy = radius * ct;
    const sz = radius * st * Math.sin(phi);

    for (let k = 0; k < beamPerBeam; k++) {
      const t = k / (beamPerBeam - 1);
      bPos[bi * 3] = sx * (1 - t) + (Math.random() - 0.5) * 0.06;
      bPos[bi * 3 + 1] = sy * (1 - t) + (Math.random() - 0.5) * 0.06;
      bPos[bi * 3 + 2] = sz * (1 - t) + (Math.random() - 0.5) * 0.06;
      const bright = (0.25 + Math.random() * 0.2) * (1 - t * 0.55);
      bColor[bi * 3] = RING_COLOR.r * bright;
      bColor[bi * 3 + 1] = RING_COLOR.g * bright;
      bColor[bi * 3 + 2] = RING_COLOR.b * bright;
      bSize[bi] = 0.04 + Math.random() * 0.07;
      bi++;
    }
  }

  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute("position", new THREE.BufferAttribute(bPos, 3));
  beamGeo.setAttribute("color", new THREE.BufferAttribute(bColor, 3));
  beamGeo.setAttribute("size", new THREE.BufferAttribute(bSize, 1));
  const beamPts = new THREE.Points(
    beamGeo,
    createPointSpriteMaterial(createGlowSpriteTexture()),
  );
  beamPts.frustumCulled = false;
  group.add(beamPts);

  // --- Dyson plates: hex/oct panels orbiting at three latitude bands ---
  const plateDefs = [
    { theta: 55 * DEG, phi: 0.2, phiSpeed: 0.02, sides: 6, size: 0.75 },
    { theta: 55 * DEG, phi: 1.8, phiSpeed: 0.018, sides: 8, size: 0.65 },
    { theta: 55 * DEG, phi: 3.4, phiSpeed: 0.022, sides: 6, size: 0.8 },
    { theta: 55 * DEG, phi: 5.0, phiSpeed: 0.019, sides: 8, size: 0.7 },
    { theta: 90 * DEG, phi: 0.9, phiSpeed: -0.016, sides: 6, size: 0.85 },
    { theta: 90 * DEG, phi: 2.5, phiSpeed: -0.018, sides: 8, size: 0.75 },
    { theta: 90 * DEG, phi: 4.1, phiSpeed: -0.015, sides: 6, size: 0.8 },
    { theta: 90 * DEG, phi: 5.7, phiSpeed: -0.02, sides: 8, size: 0.7 },
    { theta: 125 * DEG, phi: 1.1, phiSpeed: 0.017, sides: 6, size: 0.75 },
    { theta: 125 * DEG, phi: 3.0, phiSpeed: 0.021, sides: 8, size: 0.65 },
    { theta: 125 * DEG, phi: 4.7, phiSpeed: 0.018, sides: 6, size: 0.7 },
  ];

  const plates: PlateState[] = [];
  const pickables: THREE.Mesh[] = [];
  const outward = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const tiltAxis = new THREE.Vector3();
  const qTilt = new THREE.Quaternion();
  const diskStart = new THREE.Vector3();
  const beamEnd = new THREE.Vector3();
  const flow = new THREE.Vector3();
  const fillColor = new THREE.Color();
  const borderColor = new THREE.Color();
  const poleFallback = new THREE.Vector3(1, 0, 0);

  let hoveredIndex: number | null = null;
  let chargedTotal = 0;
  let pulseLeft = 0;
  let harvestTime = 0;
  let coarsePointer = false;

  for (let i = 0; i < plateDefs.length; i++) {
    const def = plateDefs[i];
    const made = makePlate(def.sides, def.size, i);
    group.add(made.g);

    const harvest = makeHarvestBeam();
    group.add(harvest.line, harvest.pts);

    const st = Math.sin(def.theta);
    const ct = Math.cos(def.theta);
    made.g.position.set(
      radius * st * Math.cos(def.phi),
      radius * ct,
      radius * st * Math.sin(def.phi),
    );
    outward.set(st * Math.cos(def.phi), ct, st * Math.sin(def.phi));
    made.g.quaternion.setFromUnitVectors(PLATE_Z, outward);

    plates.push({
      g: made.g,
      fill: made.fill,
      border: made.border,
      hit: made.hit,
      theta: def.theta,
      phi: def.phi,
      phiSpeed: def.phiSpeed,
      charged: false,
      chargeMix: 0,
      hoverMix: 0,
      beam: harvest.line,
      beamMat: harvest.mat,
      harvestPts: harvest.pts,
      harvestPos: harvest.positions,
    });
    pickables.push(made.hit);
  }

  function applyHitScale() {
    const scale = coarsePointer ? HIT_SCALE_COARSE : HIT_SCALE_FINE;
    for (const p of plates) p.hit.scale.setScalar(scale);
  }

  function hideHarvest(p: PlateState) {
    p.beam.visible = false;
    p.harvestPts.visible = false;
    p.beamMat.opacity = 0;
  }

  function updateHarvestBeam(p: PlateState, reducedMotion: boolean) {
    if (!p.charged && p.chargeMix <= 0.01) {
      hideHarvest(p);
      return;
    }

    beamEnd.copy(p.g.position);
    const xz = Math.hypot(beamEnd.x, beamEnd.z) || 1;
    diskStart.set(
      (beamEnd.x / xz) * DISK_HARVEST_RADIUS,
      0,
      (beamEnd.z / xz) * DISK_HARVEST_RADIUS,
    );

    const linePos = p.beam.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    linePos.setXYZ(0, diskStart.x, diskStart.y, diskStart.z);
    linePos.setXYZ(1, beamEnd.x, beamEnd.y, beamEnd.z);
    linePos.needsUpdate = true;

    const mix = p.chargeMix;
    p.beam.visible = mix > 0.02;
    p.beamMat.opacity = 0.18 * mix + (pulseLeft > 0 ? 0.22 : 0);

    if (reducedMotion) {
      p.harvestPts.visible = false;
      return;
    }

    p.harvestPts.visible = mix > 0.05;
    flow.copy(beamEnd).sub(diskStart);
    for (let i = 0; i < HARVEST_PARTICLES; i++) {
      const t = (i / HARVEST_PARTICLES + harvestTime * 0.35) % 1;
      p.harvestPos[i * 3] = diskStart.x + flow.x * t;
      p.harvestPos[i * 3 + 1] = diskStart.y + flow.y * t;
      p.harvestPos[i * 3 + 2] = diskStart.z + flow.z * t;
    }
    const attr = p.harvestPts.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  function orientPlate(p: PlateState, reducedMotion: boolean) {
    const st = Math.sin(p.theta);
    const ct = Math.cos(p.theta);
    outward.set(st * Math.cos(p.phi), ct, st * Math.sin(p.phi));
    p.g.quaternion.setFromUnitVectors(PLATE_Z, outward);

    const tilt = reducedMotion ? 0 : p.chargeMix * TILT_RAD;
    if (tilt <= 0.0001) return;
    tangent.copy(Math.abs(outward.y) < 0.95 ? LOCAL_Y : poleFallback);
    tiltAxis.crossVectors(outward, tangent);
    if (tiltAxis.lengthSq() < 1e-8) return;
    tiltAxis.normalize();
    qTilt.setFromAxisAngle(tiltAxis, tilt);
    p.g.quaternion.premultiply(qTilt);
  }

  function paintPlate(p: PlateState, reducedMotion: boolean) {
    const mix = p.chargeMix;
    fillColor.copy(COOL_FILL).lerp(WARM_FILL, mix);
    borderColor.copy(COOL_BORDER).lerp(WARM_BORDER, mix);
    p.fill.color.copy(fillColor);
    p.border.color.copy(borderColor);

    const hoverBoost = !p.charged ? p.hoverMix : 0;
    const pulse = p.charged && pulseLeft > 0 ? pulseLeft / 0.5 : 0;
    p.fill.opacity = 0.08 + mix * 0.08 + hoverBoost * 0.04 + pulse * 0.16;
    p.border.opacity =
      0.6 + mix * 0.22 + hoverBoost * 0.28 + (reducedMotion ? 0 : pulse * 0.28);
  }

  function update(orbitDt: number, realDt: number, reducedMotion: boolean) {
    harvestTime += reducedMotion ? 0 : realDt;

    qSpin1.setFromAxisAngle(LOCAL_Y, 0.013 * orbitDt);
    ring1.quaternion.multiply(qSpin1);

    qSpin2.setFromAxisAngle(LOCAL_Y, -0.01 * orbitDt);
    ring2.quaternion.multiply(qSpin2);

    if (pulseLeft > 0) pulseLeft = Math.max(0, pulseLeft - realDt);

    const ease = Math.min(1, realDt * 6);
    for (const p of plates) {
      p.phi += p.phiSpeed * orbitDt;
      const st = Math.sin(p.theta);
      const ct = Math.cos(p.theta);
      p.g.position.set(
        radius * st * Math.cos(p.phi),
        radius * ct,
        radius * st * Math.sin(p.phi),
      );

      const chargeTarget = p.charged ? 1 : 0;
      if (reducedMotion) p.chargeMix = chargeTarget;
      else p.chargeMix += (chargeTarget - p.chargeMix) * ease;

      const hoverTarget =
        hoveredIndex !== null && plates[hoveredIndex] === p && !p.charged
          ? 1
          : 0;
      p.hoverMix += (hoverTarget - p.hoverMix) * Math.min(1, realDt * 10);

      orientPlate(p, reducedMotion);
      paintPlate(p, reducedMotion);
      updateHarvestBeam(p, reducedMotion);
    }
  }

  const api: DysonSphere = {
    group,
    pickables,
    update,
    setCoarsePointer(coarse) {
      coarsePointer = coarse;
      applyHitScale();
    },
    hoverPlate(index) {
      hoveredIndex = index;
    },
    plateIndexFromObject(object) {
      const index = object.userData.plateIndex;
      return typeof index === "number" ? index : -1;
    },
    isCharged(index) {
      return plates[index]?.charged === true;
    },
    chargedCount() {
      return chargedTotal;
    },
    isComplete() {
      return chargedTotal >= DYSON_CHARGE_TARGET;
    },
    chargePlate(index) {
      const plate = plates[index];
      if (!plate || plate.charged || chargedTotal >= DYSON_CHARGE_TARGET) {
        return { charged: false, count: chargedTotal };
      }
      plate.charged = true;
      chargedTotal += 1;
      return { charged: true, count: chargedTotal };
    },
    pulseCharged() {
      pulseLeft = 0.5;
    },
    reset() {
      chargedTotal = 0;
      pulseLeft = 0;
      hoveredIndex = null;
      for (const p of plates) {
        p.charged = false;
        p.chargeMix = 0;
        p.hoverMix = 0;
        hideHarvest(p);
        paintPlate(p, true);
      }
    },
  };

  return api;
}
