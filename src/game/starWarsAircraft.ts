import * as THREE from 'three';
import type { TextureLibrary } from './textures';

export type StarWarsAircraftKind =
  | 'xwing'
  | 'tie_fighter'
  | 'lambda_shuttle'
  | 'yt_freighter'
  | 'ywing'
  | 'skyhopper';

interface SharedAircraftResources {
  plumeGeo: THREE.ConeGeometry;
  strobeGeo: THREE.SphereGeometry;
  redStrobeMat: THREE.MeshBasicMaterial;
  greenStrobeMat: THREE.MeshBasicMaterial;
  amberStrobeMat: THREE.MeshBasicMaterial;
  contrailGeo: THREE.PlaneGeometry;
  contrailMat: THREE.MeshBasicMaterial;
}

const _sharedCache = new WeakMap<THREE.Texture, SharedAircraftResources>();

function getSharedResources(tex: TextureLibrary): SharedAircraftResources {
  const cached = _sharedCache.get(tex.metalPlating);
  if (cached) return cached;

  const res: SharedAircraftResources = {
    plumeGeo: new THREE.ConeGeometry(0.18, 2.4, 8, 1, true),
    strobeGeo: new THREE.SphereGeometry(0.075, 6, 6),
    redStrobeMat: new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
    greenStrobeMat: new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    amberStrobeMat: new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    contrailGeo: new THREE.PlaneGeometry(0.12, 8.5),
    contrailMat: new THREE.MeshBasicMaterial({
      color: 0xfff3dc,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  };
  res.plumeGeo.rotateX(-Math.PI / 2);
  res.contrailGeo.rotateX(-Math.PI / 2);
  _sharedCache.set(tex.metalPlating, res);
  return res;
}

function makeHullMat(tex: TextureLibrary, color: number, shininess = 38, specular = 0x94a3b8) {
  return new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color,
    specular,
    shininess,
  });
}

function makeGlassMat(tint = 0x0a111d, emissive = 0x0d2842) {
  return new THREE.MeshPhongMaterial({
    color: tint,
    emissive,
    emissiveIntensity: 0.32,
    specular: 0xbfe0ff,
    shininess: 110,
  });
}

function makePlumeMat(color: number, opacity = 0.36) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function disableShadows(group: THREE.Group) {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });
}

function addThruster(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  length: number,
  color: number,
  res: SharedAircraftResources
): THREE.Mesh {
  const core = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.85, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  core.rotation.y = Math.PI;
  core.position.set(x, y, z - 0.012);
  parent.add(core);

  const ring = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 1.15, 10),
    new THREE.MeshBasicMaterial({ color })
  );
  ring.rotation.y = Math.PI;
  ring.position.set(x, y, z);
  parent.add(ring);

  const plume = new THREE.Mesh(res.plumeGeo, makePlumeMat(color, 0.34));
  plume.scale.set(radius / 0.18, radius / 0.18, length / 2.4);
  plume.position.set(x, y, z - length * 0.5);
  plume.userData.baseScaleZ = plume.scale.z;
  plume.userData.isThrusterPlume = true;
  parent.add(plume);
  return plume;
}

function addStrobe(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mat: THREE.MeshBasicMaterial,
  res: SharedAircraftResources,
  scale = 1
) {
  const dot = new THREE.Mesh(res.strobeGeo, mat);
  dot.position.set(x, y, z);
  dot.scale.setScalar(scale);
  dot.userData.isNavStrobe = true;
  parent.add(dot);
}

function addContrail(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  length: number,
  res: SharedAircraftResources
) {
  const trail = new THREE.Mesh(res.contrailGeo, res.contrailMat);
  trail.scale.set(1, 1, length / 8.5);
  trail.position.set(x, y, z - length * 0.5);
  parent.add(trail);
}

/**
 * Screen-accurate T-65B X-Wing Starfighter (Incom Corp.):
 * Tapered faceted elongated nose fuselage, framed glass cockpit canopy, recessed R2 unit,
 * swept trapezoidal S-foils in authentic 14-degree attack X-stance, 4 Incom 4L4 turbine pods
 * with hollow intakes, Red Five squadron stripes, and KX9 twin-stage cannons with fork tips.
 * Forward = +Z.
 */
function buildXWing(tex: TextureLibrary, res: SharedAircraftResources): THREE.Group {
  const g = new THREE.Group();
  const hull = makeHullMat(tex, 0xded8cc, 40, 0xd1d5db);
  const weather = makeHullMat(tex, 0x9fa3a8, 28, 0x94a3b8);
  const red = makeHullMat(tex, 0xa82e24, 34, 0xfca5a5);
  const gunmetal = makeHullMat(tex, 0x353b44, 58, 0xcbd5e1);
  const darkBore = new THREE.MeshBasicMaterial({ color: 0x090c10 });
  const glass = makeGlassMat(0x09131f, 0x13324f);
  const astroBody = makeHullMat(tex, 0x1d4ed8, 66, 0xbfdbfe);

  // 1. Sleek extruded side-profile main hull (long pointed nose + stepped engine bay)
  const sideProfile = new THREE.Shape();
  sideProfile.moveTo(-2.85, -0.44);
  sideProfile.lineTo(0.85, -0.46);
  sideProfile.lineTo(5.65, -0.18); // bottom nose slope
  sideProfile.lineTo(5.85, 0.04);  // sharp nose tip
  sideProfile.lineTo(1.25, 0.44);  // upper nose deck slope
  sideProfile.lineTo(-0.95, 0.48); // cockpit rear deck
  sideProfile.lineTo(-2.85, 0.44); // tail block
  sideProfile.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(sideProfile, {
    depth: 0.92,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  hullGeo.translate(0, 0, -0.46);
  hullGeo.rotateY(-Math.PI / 2);
  const fuselage = new THREE.Mesh(hullGeo, hull);
  g.add(fuselage);

  // Taper nose width smoothly with an angled overlay cap
  const noseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 0.72, 6), weather);
  noseCap.rotation.x = Math.PI / 2;
  noseCap.rotation.y = Math.PI / 6;
  noseCap.position.set(0, -0.05, 5.98);
  g.add(noseCap);

  // Side fuselage weathering & Red Five cheek stripes
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 3.6), red);
    cheek.position.set(sx * 0.56, 0.05, 1.9);
    g.add(cheek);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 1.85), weather);
    panel.position.set(sx * 0.55, -0.12, -1.65);
    g.add(panel);
  }

  // 2. Angular framed cockpit canopy + nose avionics cowling
  const canopyBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 1.88), weather);
  canopyBase.position.set(0, 0.52, -0.05);
  g.add(canopyBase);
  const canopyGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 1.72, 6), glass);
  canopyGlass.rotation.x = Math.PI / 2;
  canopyGlass.scale.set(1.0, 1.0, 0.72);
  canopyGlass.position.set(0, 0.66, 0.02);
  g.add(canopyGlass);
  // Crisp grey frame bow across windshield
  const frameBow = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.08), hull);
  frameBow.position.set(0, 0.76, 0.35);
  g.add(frameBow);

  // Recessed R2 astromech dome directly behind canopy
  const astroCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.14, 10), gunmetal);
  astroCollar.position.set(0, 0.54, -1.18);
  g.add(astroCollar);
  const astroDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55),
    astroBody
  );
  astroDome.position.set(0, 0.58, -1.18);
  g.add(astroDome);

  // Rear sensor bulkhead between engines
  const rearBulk = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.76, 0.34), gunmetal);
  rearBulk.position.set(0, 0.0, -2.92);
  g.add(rearBulk);

  // 3. Authentic swept trapezoidal S-foils + Incom 4L4 turbine pods + KX9 wingtip laser cannons
  const rightFoilShape = new THREE.Shape();
  rightFoilShape.moveTo(0, -1.25);  // root trailing edge
  rightFoilShape.lineTo(0, 0.85);    // root leading edge
  rightFoilShape.lineTo(3.45, 0.35); // swept tip leading edge
  rightFoilShape.lineTo(3.45, -1.05);// tip trailing edge
  rightFoilShape.closePath();
  const foilGeo = new THREE.ExtrudeGeometry(rightFoilShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  foilGeo.rotateX(Math.PI / 2);

  const foilConfigs = [
    { sx: 1, sy: 1, angle: 0.24 },
    { sx: 1, sy: -1, angle: -0.24 },
    { sx: -1, sy: 1, angle: -0.24 },
    { sx: -1, sy: -1, angle: 0.24 },
  ];

  for (const fc of foilConfigs) {
    const wp = new THREE.Group();
    wp.position.set(fc.sx * 0.55, fc.sy * 0.18, -1.55);
    wp.rotation.z = fc.angle;

    const wing = new THREE.Mesh(foilGeo, hull);
    if (fc.sx < 0) wing.scale.x = -1;
    wing.position.set(0, 0.055, 0);
    wp.add(wing);

    // Red Five wing identification bars (authentic asymmetric rebel stripe block!)
    const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 1.38), red);
    wingStripe.position.set(fc.sx * 2.25, 0, -0.22);
    wp.add(wingStripe);
    const tipStripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 1.24), weather);
    tipStripe.position.set(fc.sx * 1.48, 0, -0.18);
    wp.add(tipStripe);

    // Heavy forward turbine nacelle housing + hollow dark intake bore
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 1.38, 12), hull);
    intake.rotation.x = Math.PI / 2;
    intake.position.set(fc.sx * 0.62, fc.sy * 0.31, 0.42);
    wp.add(intake);
    const intakeRed = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.365, 0.26, 12), red);
    intakeRed.rotation.x = Math.PI / 2;
    intakeRed.position.set(fc.sx * 0.62, fc.sy * 0.31, 0.78);
    wp.add(intakeRed);
    const bore = new THREE.Mesh(new THREE.CircleGeometry(0.27, 10), darkBore);
    bore.position.set(fc.sx * 0.62, fc.sy * 0.31, 1.12);
    wp.add(bore);

    // Slender ribbed rear exhaust nozzle tube
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.26, 2.35, 10), gunmetal);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(fc.sx * 0.62, fc.sy * 0.31, -1.22);
    wp.add(tube);
    const exhRing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.22, 10), weather);
    exhRing.rotation.x = Math.PI / 2;
    exhRing.position.set(fc.sx * 0.62, fc.sy * 0.31, -2.35);
    wp.add(exhRing);

    // Authentic KX9 Laser Cannon: rear shroud + cooling jacket + long barrel + tip flash fork
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.65, 8), weather);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(fc.sx * 3.45, 0, -0.35);
    wp.add(shroud);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.068, 2.65, 6), gunmetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(fc.sx * 3.45, 0, 1.72);
    wp.add(barrel);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.32), gunmetal);
    fork.position.set(fc.sx * 3.45, 0, 3.05);
    wp.add(fork);

    // Pinkish-amber Incom ion drive exhaust glow
    addThruster(wp, fc.sx * 0.62, fc.sy * 0.31, -2.47, 0.19, 3.4, 0xfb7185, res);
    if (fc.sy > 0) {
      addContrail(wp, fc.sx * 3.45, 0, -1.15, 7.6, res);
      addStrobe(
        wp,
        fc.sx * 3.45,
        0.12,
        -0.65,
        fc.sx > 0 ? res.greenStrobeMat : res.redStrobeMat,
        res,
        0.85
      );
    }

    g.add(wp);
  }

  disableShadows(g);
  return g;
}

/**
 * Screen-accurate Imperial Lambda-Class T-4a Shuttle:
 * Tapered faceted main body, chiseled drooping beak cockpit with recessed dark visor slit,
 * twin chin laser turret pods, sleek tall swept dorsal stabilizer fin, and graceful
 * downward-folded dihedral wings with recessed cyan-white ion drive shroud.
 * Forward = +Z.
 */
function buildLambdaShuttle(tex: TextureLibrary, res: SharedAircraftResources): THREE.Group {
  const g = new THREE.Group();
  const white = makeHullMat(tex, 0xeae6de, 46, 0xf8fafc);
  const trim = makeHullMat(tex, 0xbec3ca, 38, 0xe2e8f0);
  const dark = makeHullMat(tex, 0x3b424c, 50, 0x94a3b8);
  const glass = makeGlassMat(0x08101a, 0x10314a);

  // 1. Sculpted tapered armored cabin hull via side extrusion
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-3.2, -0.95);
  cabinShape.lineTo(1.85, -0.95);
  cabinShape.lineTo(2.45, -0.45);
  cabinShape.lineTo(1.75, 0.95);
  cabinShape.lineTo(-2.55, 0.98);
  cabinShape.lineTo(-3.2, 0.45);
  cabinShape.closePath();
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 2.3,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -1.15);
  cabinGeo.rotateY(-Math.PI / 2);
  g.add(new THREE.Mesh(cabinGeo, white));

  // Upper beveled deck ridge
  const deckCap = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.36, 4.4), trim);
  deckCap.position.set(0, 1.05, -0.35);
  g.add(deckCap);

  // 2. Authentic drooping neck & faceted triangular cockpit head
  const neckShape = new THREE.Shape();
  neckShape.moveTo(1.65, -0.78);
  neckShape.lineTo(4.25, -1.05);
  neckShape.lineTo(4.95, -0.82);
  neckShape.lineTo(4.25, -0.05);
  neckShape.lineTo(1.55, 0.42);
  neckShape.closePath();
  const neckGeo = new THREE.ExtrudeGeometry(neckShape, {
    depth: 1.38,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  neckGeo.translate(0, 0, -0.69);
  neckGeo.rotateY(-Math.PI / 2);
  g.add(new THREE.Mesh(neckGeo, white));

  // Recessed armored brow & dark horizontal panoramic visor slit
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.65), trim);
  brow.position.set(0, -0.06, 4.15);
  brow.rotation.x = 0.55;
  g.add(brow);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.22, 0.24), glass);
  visor.position.set(0, -0.36, 4.38);
  visor.rotation.x = -0.36;
  g.add(visor);

  // Side cheek sensor ridges & chin twin laser pods
  for (const sx of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 1.45), dark);
    pod.position.set(sx * 1.42, -0.58, 1.25);
    g.add(pod);
    const cannonA = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.35, 6), dark);
    cannonA.rotation.x = Math.PI / 2;
    cannonA.position.set(sx * 1.42, -0.45, 2.35);
    g.add(cannonA);
    const cannonB = cannonA.clone();
    cannonB.position.y = -0.7;
    g.add(cannonB);
  }

  // 3. Tall sleek swept-back dorsal stabilizer fin
  const finShape = new THREE.Shape();
  finShape.moveTo(-2.75, 0);
  finShape.lineTo(1.75, 0);
  finShape.lineTo(-1.35, 6.4);
  finShape.lineTo(-2.95, 6.4);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 1,
  });
  finGeo.translate(0, 0, -0.11);
  finGeo.rotateY(-Math.PI / 2);
  const dorsal = new THREE.Mesh(finGeo, white);
  dorsal.position.set(0, 1.05, -0.18);
  g.add(dorsal);

  const finTrim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.6, 0.45), trim);
  finTrim.position.set(0, 1.85, 0.92);
  finTrim.rotation.x = -0.45;
  g.add(finTrim);

  // 4. Sweeping lower dihedral wings with hinge nacelles
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-2.5, 0);
  wingShape.lineTo(1.5, 0);
  wingShape.lineTo(-1.35, 5.75);
  wingShape.lineTo(-2.75, 5.75);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  wingGeo.translate(0, 0, -0.09);
  wingGeo.rotateY(-Math.PI / 2);

  for (const sx of [-1, 1]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 4.3, 10), trim);
    hinge.rotation.x = Math.PI / 2;
    hinge.position.set(sx * 1.28, -0.35, -0.45);
    g.add(hinge);

    const wing = new THREE.Mesh(wingGeo, white);
    wing.position.set(sx * 1.32, -0.42, -0.35);
    wing.rotation.z = sx * 2.18;
    g.add(wing);

    addStrobe(
      g,
      sx * 5.85,
      -3.75,
      -2.3,
      sx > 0 ? res.greenStrobeMat : res.redStrobeMat,
      res,
      0.95
    );
  }

  // 5. Armored rear sublight engine shroud & crisp cyan-white rectangular thruster bar
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.92, 0.45), dark);
  shroud.position.set(0, -0.02, -3.28);
  g.add(shroud);
  const barGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.34, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd })
  );
  barGlow.position.set(0, -0.02, -3.48);
  g.add(barGlow);
  for (const sx of [-0.62, 0.62]) {
    addThruster(g, sx, -0.02, -3.55, 0.22, 3.8, 0x38bdf8, res);
  }
  addStrobe(g, 0, 7.45, -2.25, res.amberStrobeMat, res, 1.05);

  disableShadows(g);
  return g;
}

/**
 * Screen-accurate Corellian YT-1300 Light Freighter (Millennium Falcon-class):
 * Stepped LatheGeometry saucer hull with beveled rim, recessed radial deck ribs,
 * tapered chamfered twin forward mandibles with trench notches, offset starboard tube +
 * conical multi-pane cockpit pod, quad dorsal laser turret, sensor dish, and curved cyan hyperdrive arc.
 * Forward = +Z.
 */
function buildYtFreighter(tex: TextureLibrary, res: SharedAircraftResources): THREE.Group {
  const g = new THREE.Group();
  const hull = makeHullMat(tex, 0xcac3b7, 34, 0xa8b0ba);
  const panel = makeHullMat(tex, 0x9ea2a6, 26, 0x94a3b8);
  const rust = makeHullMat(tex, 0x87452c, 24, 0x9a7b66);
  const dark = makeHullMat(tex, 0x353b44, 46, 0xcbd5e1);
  const glass = makeGlassMat(0x09131f, 0x0f3b5c);

  // 1. Beveled stepped saucer profile via LatheGeometry (clean classic Falcon taper!)
  const saucerPts = [
    new THREE.Vector2(0.0, -0.78),
    new THREE.Vector2(2.6, -0.78),
    new THREE.Vector2(4.25, -0.42),
    new THREE.Vector2(4.55, -0.18),
    new THREE.Vector2(4.55, 0.18),
    new THREE.Vector2(4.25, 0.42),
    new THREE.Vector2(2.4, 0.88),
    new THREE.Vector2(0.0, 0.92),
  ];
  const saucer = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 24), hull);
  g.add(saucer);

  // Radial hull ribs & rear heat exhaust pits (gives rich scale texture!)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 3.2), panel);
    rib.position.set(Math.sin(a) * 2.35, 0.64, Math.cos(a) * 2.35);
    rib.rotation.y = a;
    rib.rotation.x = 0.18;
    g.add(rib);
  }
  for (const sx of [-1.45, 1.45]) {
    for (const sz of [-1.85, -2.85]) {
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.14, 10), dark);
      vent.position.set(sx, 0.68, sz);
      vent.rotation.x = -0.18;
      g.add(vent);
    }
  }

  // 2. Tapered trapezoidal twin forward mandibles with central notch & weathering stripes
  const buildMandible = (side: -1 | 1) => {
    const mShape = new THREE.Shape();
    mShape.moveTo(0.42 * side, 2.55);
    mShape.lineTo(2.48 * side, 2.25);
    mShape.lineTo(1.78 * side, 6.45);
    mShape.lineTo(0.68 * side, 6.65);
    mShape.closePath();
    const mGeo = new THREE.ExtrudeGeometry(mShape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    mGeo.rotateX(Math.PI / 2);
    const mand = new THREE.Mesh(mGeo, hull);
    mand.position.y = 0.36;
    g.add(mand);

    // Side recessed maintenance trench stripe
    const notch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 3.5), dark);
    notch.position.set(side * 2.15, 0.0, 4.35);
    notch.rotation.y = -side * 0.16;
    g.add(notch);

    // Authentic rust-red weathered mandible deck plate
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 1.8), rust);
    patch.position.set(side * 1.32, 0.48, 4.55);
    patch.rotation.y = -side * 0.12;
    g.add(patch);
  };
  buildMandible(-1);
  buildMandible(1);

  // 3. Offset starboard docking corridor + ribbed cylindrical cockpit cone + framed glass canopy
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 2.85, 10), hull);
  tube.rotation.z = Math.PI / 2;
  tube.rotation.y = -0.34;
  tube.position.set(3.85, 0.1, 1.35);
  g.add(tube);

  const tubeBand = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.32, 10), dark);
  tubeBand.rotation.z = Math.PI / 2;
  tubeBand.rotation.y = -0.34;
  tubeBand.position.set(4.1, 0.1, 1.44);
  g.add(tubeBand);

  const cockpitBody = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.78, 3.15, 12), hull);
  cockpitBody.rotation.x = Math.PI / 2;
  cockpitBody.position.set(5.2, 0.1, 2.48);
  g.add(cockpitBody);

  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.25, 10), glass);
  canopy.rotation.x = Math.PI / 2;
  canopy.position.set(5.2, 0.1, 4.55);
  g.add(canopy);

  const canopyRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.055, 6, 12), panel);
  canopyRing.position.set(5.2, 0.1, 4.02);
  g.add(canopyRing);

  // Side recessed docking rings
  for (const sx of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 1.18, 10), dark);
    ring.rotation.z = Math.PI / 2;
    ring.position.set(sx * 4.45, 0, -0.35);
    g.add(ring);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.09, 6, 12), hull);
    lip.rotation.y = Math.PI / 2;
    lip.position.set(sx * 5.02, 0, -0.35);
    g.add(lip);
  }

  // 4. Dorsal quad-laser turret well + 4 parallel thin barrels
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.34, 12), dark);
  turretBase.position.set(0, 0.96, 0.05);
  g.add(turretBase);
  const turretDome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), panel);
  turretDome.position.set(0, 1.05, 0.05);
  g.add(turretDome);
  for (const qx of [-0.14, 0.14]) {
    for (const qy of [-0.08, 0.08]) {
      const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.05, 5), dark);
      gun.rotation.x = Math.PI / 2 + 0.25;
      gun.position.set(qx, 1.38 + qy, 0.58);
      g.add(gun);
    }
  }

  // Iconic circular sensor rectenna dish
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.72, 6), dark);
  mast.position.set(-1.85, 1.05, 1.45);
  g.add(mast);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.14, 0.22, 12), hull);
  dish.position.set(-1.85, 1.42, 1.52);
  dish.rotation.set(0.55, 0.25, 0.22);
  g.add(dish);

  // 5. Authentic curved glowing cyan-white rear sublight hyperdrive arc!
  const arcGeo = new THREE.CylinderGeometry(4.42, 4.42, 0.44, 14, 1, true, Math.PI * 0.78, Math.PI * 0.44);
  const arcGlow = new THREE.Mesh(
    arcGeo,
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide })
  );
  arcGlow.position.set(0, 0.0, 0);
  g.add(arcGlow);
  for (const a of [Math.PI * 0.86, Math.PI, Math.PI * 1.14]) {
    addThruster(g, Math.sin(a) * 4.46, 0.0, Math.cos(a) * 4.46, 0.22, 4.2, 0x38bdf8, res);
  }

  addStrobe(g, -4.95, 0.22, -0.35, res.redStrobeMat, res, 1.0);
  addStrobe(g, 5.2, 0.72, 2.4, res.greenStrobeMat, res, 1.0);
  disableShadows(g);
  return g;
}

/**
 * TIE/ln Starfighter (kept in library for optional encounters/patrols).
 */
function buildTieFighter(tex: TextureLibrary, res: SharedAircraftResources): THREE.Group {
  const g = new THREE.Group();
  const hull = makeHullMat(tex, 0x8b95a3, 52, 0xe2e8f0);
  const darkMetal = makeHullMat(tex, 0x262c34, 40, 0x64748b);
  const solarMat = new THREE.MeshPhongMaterial({
    color: 0x111827,
    emissive: 0x0f172a,
    emissiveIntensity: 0.2,
    specular: 0x475569,
    shininess: 76,
    side: THREE.DoubleSide,
  });

  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), hull);
  g.add(pod);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.085, 6, 12), darkMetal);
  bezel.position.set(0, 0, 0.78);
  g.add(bezel);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), makeGlassMat(0x090d14, 0x0b1929));
  glass.position.set(0, 0, 0.8);
  g.add(glass);
  for (const sx of [-0.28, 0.28]) addThruster(g, sx, 0, -0.92, 0.13, 1.8, 0xef4444, res);

  const hexShape = new THREE.Shape();
  hexShape.moveTo(0, 2.35);
  hexShape.lineTo(1.58, 1.25);
  hexShape.lineTo(1.58, -1.25);
  hexShape.lineTo(0, -2.35);
  hexShape.lineTo(-1.58, -1.25);
  hexShape.lineTo(-1.58, 1.25);
  hexShape.closePath();
  const panelGeo = new THREE.ShapeGeometry(hexShape);
  panelGeo.rotateY(Math.PI / 2);

  const rimPts = [
    [0, 2.35],
    [1.58, 1.25],
    [1.58, -1.25],
    [0, -2.35],
    [-1.58, -1.25],
    [-1.58, 1.25],
  ];

  for (const sx of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.85, 6), hull);
    pylon.rotation.z = Math.PI / 2;
    pylon.position.set(sx * 1.45, 0, 0);
    g.add(pylon);
    const wingGroup = new THREE.Group();
    wingGroup.position.set(sx * 2.35, 0, 0);
    wingGroup.add(new THREE.Mesh(panelGeo, solarMat));
    for (let i = 0; i < rimPts.length; i++) {
      const [z1, y1] = rimPts[i];
      const [z2, y2] = rimPts[(i + 1) % rimPts.length];
      const len = Math.hypot(z2 - z1, y2 - y1);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, len + 0.08), hull);
      bar.position.set(0, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
      bar.rotation.x = Math.atan2(-(y2 - y1), z2 - z1);
      wingGroup.add(bar);
    }
    for (let i = 0; i < 3; i++) {
      const [z1, y1] = rimPts[i];
      const [z2, y2] = rimPts[i + 3];
      const len = Math.hypot(z2 - z1, y2 - y1);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, len), hull);
      strut.rotation.x = Math.atan2(-(y2 - y1), z2 - z1);
      wingGroup.add(strut);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.16, 6), hull);
    hub.rotation.z = Math.PI / 2;
    wingGroup.add(hub);
    g.add(wingGroup);
  }
  addStrobe(g, 0, 1.02, -0.25, res.redStrobeMat, res, 0.85);
  disableShadows(g);
  return g;
}

/**
 * BTL-A4 Y-Wing Starfighter (kept in library).
 */
function buildYWing(tex: TextureLibrary, res: SharedAircraftResources): THREE.Group {
  const g = new THREE.Group();
  const hull = makeHullMat(tex, 0xc8c3b8, 38);
  const gold = makeHullMat(tex, 0xd9a13a, 42, 0xfde68a);
  const dark = makeHullMat(tex, 0x374151, 52, 0x94a3b8);
  const glass = makeGlassMat(0x0b1220, 0x1e3a5f);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.84, 3.2), hull);
  head.position.set(0, 0, 2.35);
  g.add(head);
  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.22, 1.85), gold);
  goldTrim.position.set(0, 0.16, 2.75);
  g.add(goldTrim);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 1.3), glass);
  canopy.position.set(0, 0.48, 2.35);
  canopy.rotation.x = 0.2;
  g.add(canopy);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 3.2), dark);
  spine.position.set(0, 0.04, -0.75);
  g.add(spine);
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.34, 0.88), dark);
  crossBeam.position.set(0, 0, -0.55);
  g.add(crossBeam);
  for (const sx of [-1, 1]) {
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.6, 8), hull);
    nac.rotation.x = Math.PI / 2;
    nac.position.set(sx * 1.92, 0, -1.55);
    g.add(nac);
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 1.35, 8), gold);
    cowl.rotation.x = Math.PI / 2;
    cowl.position.set(sx * 1.92, 0, 0.72);
    g.add(cowl);
    addThruster(g, sx * 1.92, 0, -3.86, 0.32, 4.2, 0x38bdf8, res);
    addContrail(g, sx * 1.92, 0, -3.8, 6.8, res);
  }
  addStrobe(g, 0, 0.65, 1.2, res.amberStrobeMat, res, 0.9);
  disableShadows(g);
  return g;
}

/**
 * T-16 Skyhopper (kept in library).
 */
function buildSkyhopper(tex: TextureLibrary, res: SharedAircraftResources): THREE.Group {
  const g = new THREE.Group();
  const hull = makeHullMat(tex, 0xe8dfd0, 44);
  const orange = makeHullMat(tex, 0xd46a2c, 36, 0xfdba74);
  const dark = makeHullMat(tex, 0x2f3640, 45);
  const glass = makeGlassMat(0x0f172a, 0x38bdf8);
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.56, 4.8, 6), hull);
  fuselage.rotation.x = Math.PI / 2;
  g.add(fuselage);
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 1.15), glass);
  cockpit.position.set(0, 0.36, 0.6);
  g.add(cockpit);
  for (let i = 0; i < 3; i++) {
    const fg = new THREE.Group();
    fg.position.set(0, 0, -1.15);
    fg.rotation.z = [0, 2.1, -2.1][i];
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.45, 1.35), i === 0 ? hull : orange);
    blade.position.set(0, 1.35, 0);
    fg.add(blade);
    g.add(fg);
  }
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.45, 8), dark);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 0, -2.48);
  g.add(nozzle);
  addThruster(g, 0, 0, -2.72, 0.24, 2.8, 0xfbbf24, res);
  addStrobe(g, 0, 2.58, -1.15, res.amberStrobeMat, res, 0.75);
  disableShadows(g);
  return g;
}

/**
 * Builds an iconic, weathered, zero-shadow Star Wars spacecraft ready for sky traffic.
 * Forward axis is +Z.
 */
export function buildStarWarsAircraft(
  kind: StarWarsAircraftKind,
  tex: TextureLibrary,
  scale = 1
): THREE.Group {
  const res = getSharedResources(tex);
  let ship: THREE.Group;
  switch (kind) {
    case 'xwing':
      ship = buildXWing(tex, res);
      break;
    case 'tie_fighter':
      ship = buildTieFighter(tex, res);
      break;
    case 'lambda_shuttle':
      ship = buildLambdaShuttle(tex, res);
      break;
    case 'yt_freighter':
      ship = buildYtFreighter(tex, res);
      break;
    case 'ywing':
      ship = buildYWing(tex, res);
      break;
    case 'skyhopper':
    default:
      ship = buildSkyhopper(tex, res);
      break;
  }
  if (scale !== 1) ship.scale.setScalar(scale);
  ship.userData.dynamic = true;
  ship.userData.aircraftKind = kind;
  return ship;
}

/**
 * Subtle per-frame thruster shimmer & aviation strobe blink for flying Star Wars aircraft.
 * Zero allocations and zero PointLights for locked city FPS.
 */
export function animateAircraftLights(group: THREE.Group, elapsed: number, phaseOffset = 0) {
  const flicker = 0.88 + 0.16 * Math.sin(elapsed * 18 + phaseOffset * 3.1);
  const strobeOn = Math.sin(elapsed * 4.2 + phaseOffset * 5.3) > 0.78;
  group.traverse((obj) => {
    if (obj.userData?.isThrusterPlume && typeof obj.userData.baseScaleZ === 'number') {
      obj.scale.z = obj.userData.baseScaleZ * flicker;
    } else if (obj.userData?.isNavStrobe) {
      obj.visible = strobeOn;
    }
  });
}
