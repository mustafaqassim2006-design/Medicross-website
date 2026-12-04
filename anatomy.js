/* Medicross: interactive holographic anatomy (Three.js r128, no external models).
   The body is a smooth signed-distance figure polygonised once with marching cubes. */
(function () {
  'use strict';
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  /* ---------- signed distance helpers ---------- */
  function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function capR(px, py, pz, a, b, ra, rb) {
    const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
    const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
    let h = (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz); h = h < 0 ? 0 : h > 1 ? 1 : h;
    const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
  }
  function ell(px, py, pz, c, r) {
    const qx = (px - c[0]) / r[0], qy = (py - c[1]) / r[1], qz = (pz - c[2]) / r[2];
    const k0 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    const k1 = Math.sqrt(qx * qx / (r[0] * r[0]) + qy * qy / (r[1] * r[1]) + qz * qz / (r[2] * r[2]));
    return k1 === 0 ? -Math.min(r[0], r[1], r[2]) : k0 * (k0 - 1) / k1;
  }

  /* ---------- the figure (metres, y up, facing +z) ---------- */
  function side(px, py, pz, s) {
    const x = px * s; // mirror
    // arm
    let arm = capR(x, py, pz, [0.185, 1.405, -0.012], [0.232, 1.13, -0.024], 0.052, 0.04);
    arm = smin(arm, capR(x, py, pz, [0.232, 1.13, -0.024], [0.258, 0.885, 0.02], 0.039, 0.028), 0.03);
    arm = smin(arm, ell(x, py, pz, [0.262, 0.805, 0.03], [0.022, 0.068, 0.042]), 0.03);
    arm = smin(arm, ell(x, py, pz, [0.2, 1.39, -0.01], [0.07, 0.06, 0.065]), 0.04); // deltoid
    // leg
    let leg = capR(x, py, pz, [0.088, 0.9, 0.0], [0.098, 0.5, 0.012], 0.088, 0.056);
    leg = smin(leg, capR(x, py, pz, [0.098, 0.5, 0.012], [0.098, 0.085, -0.012], 0.053, 0.032), 0.03);
    leg = smin(leg, ell(x, py, pz, [0.098, 0.35, -0.022], [0.05, 0.11, 0.05]), 0.04); // calf
    leg = smin(leg, ell(x, py, pz, [0.102, 0.034, 0.04], [0.04, 0.03, 0.095]), 0.03); // foot
    return { arm, leg };
  }
  function body(px, py, pz) {
    let d = ell(px, py, pz, [0, 1.635, 0.005], [0.083, 0.108, 0.094]); // head
    d = smin(d, ell(px, py, pz, [0, 1.567, 0.026], [0.058, 0.05, 0.064]), 0.04); // jaw
    d = smin(d, capR(px, py, pz, [0, 1.46, -0.006], [0, 1.56, 0], 0.054, 0.047), 0.045); // neck
    let t = capR(px, py, pz, [-0.16, 1.425, -0.012], [0.16, 1.425, -0.012], 0.056, 0.056); // shoulders
    t = smin(t, ell(px, py, pz, [0, 1.29, 0.0], [0.163, 0.17, 0.104]), 0.07); // chest
    t = smin(t, ell(px, py, pz, [0, 1.1, 0.0], [0.133, 0.16, 0.09]), 0.07); // waist
    t = smin(t, ell(px, py, pz, [0, 0.94, -0.006], [0.162, 0.118, 0.1]), 0.07); // pelvis
    d = smin(d, t, 0.06);
    const L = side(px, py, pz, 1), R = side(px, py, pz, -1);
    const sx = px >= 0 ? L : R; // the arm/leg nearest this side is enough
    d = smin(d, sx.arm, 0.035);
    d = smin(d, sx.leg, 0.04);
    return d;
  }

  /* ---------- marching cubes over a box grid ---------- */
  const CO = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const ED = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  function polygonise(f, bmin, bmax, step, ET, TT) {
    const nx = Math.ceil((bmax[0] - bmin[0]) / step) + 1, ny = Math.ceil((bmax[1] - bmin[1]) / step) + 1, nz = Math.ceil((bmax[2] - bmin[2]) / step) + 1;
    const val = new Float32Array(nx * ny * nz);
    const id = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) { const z = bmin[2] + k * step;
      for (let j = 0; j < ny; j++) { const y = bmin[1] + j * step;
        for (let i = 0; i < nx; i++) val[id(i, j, k)] = f(bmin[0] + i * step, y, z); } }
    const pos = [], idx = [], map = new Map();
    const cv = new Float32Array(8), vid = new Int32Array(12);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let ci = 0;
      for (let c = 0; c < 8; c++) { const v = val[id(i + CO[c][0], j + CO[c][1], k + CO[c][2])]; cv[c] = v; if (v > 0) ci |= 1 << c; }
      const bits = ET[ci]; if (!bits) continue;
      for (let e = 0; e < 12; e++) {
        if (!(bits & (1 << e))) continue;
        const a = ED[e][0], b = ED[e][1];
        const ai = i + CO[a][0], aj = j + CO[a][1], ak = k + CO[a][2], bi = i + CO[b][0], bj = j + CO[b][1], bk = k + CO[b][2];
        const axis = ai !== bi ? 0 : aj !== bj ? 1 : 2;
        const key = id(Math.min(ai, bi), Math.min(aj, bj), Math.min(ak, bk)) * 3 + axis;
        let v = map.get(key);
        if (v === undefined) {
          const va = cv[a], vb = cv[b], tt = va / (va - vb);
          pos.push(bmin[0] + (ai + (bi - ai) * tt) * step, bmin[1] + (aj + (bj - aj) * tt) * step, bmin[2] + (ak + (bk - ak) * tt) * step);
          v = pos.length / 3 - 1; map.set(key, v);
        }
        vid[e] = v;
      }
      const o = ci << 4;
      for (let t = 0; TT[o + t] !== -1; t += 3) idx.push(vid[TT[o + t]], vid[TT[o + t + 1]], vid[TT[o + t + 2]]);
    }
    // normals from the field gradient, and consistent winding
    const P = new Float32Array(pos), N = new Float32Array(P.length), e = step * 0.5;
    for (let n = 0; n < P.length; n += 3) {
      const x = P[n], y = P[n + 1], z = P[n + 2];
      let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1; N[n] = gx / l; N[n + 1] = gy / l; N[n + 2] = gz / l;
    }
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
      const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
      if (fx * N[a] + fy * N[a + 1] + fz * N[a + 2] < 0) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
    }
    return { P, N, I: new Uint32Array(idx) };
  }
  function toGeometry(r) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(r.P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(r.N, 3));
    g.setIndex(new THREE.BufferAttribute(r.I, 1));
    return g;
  }
  const BOX = [[-0.33, -0.012, -0.14], [0.33, 1.765, 0.16], 0.0085];
  /* build the body off the main thread so scrolling never stalls */
  function buildBody(done) {
    const ET = Array.from(THREE.edgeTable), TT = Array.from(THREE.triTable);
    try {
      const src = [smin, capR, ell, side, body, polygonise].map(f => f.toString()).join('\n') +
        '\nconst CO=' + JSON.stringify(CO) + ',ED=' + JSON.stringify(ED) + ';' +
        '\nonmessage=function(e){var d=e.data;var r=polygonise(body,d.b[0],d.b[1],d.b[2],d.ET,d.TT);postMessage(r,[r.P.buffer,r.N.buffer,r.I.buffer]);};';
      const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      w.onmessage = e => { done(toGeometry(e.data)); w.terminate(); };
      w.onerror = () => { w.terminate(); done(toGeometry(polygonise(body, BOX[0], BOX[1], BOX[2], ET, TT))); };
      w.postMessage({ b: BOX, ET, TT });
    } catch (err) { done(toGeometry(polygonise(body, BOX[0], BOX[1], BOX[2], ET, TT))); }
  }

  /* ---------- hologram shader ---------- */
  function holoMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScan: { value: 1 }, uA: { value: new THREE.Color('#2f7fc1') }, uB: { value: new THREE.Color('#bfe3ff') }, uFocusY: { value: -10 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(normalMatrix*normal);
          vec4 mv = viewMatrix*w; vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime; uniform float uScan; uniform vec3 uA; uniform vec3 uB; uniform float uFocusY;
        varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main(){
          float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
          float lines = 0.55 + 0.45*sin(vW.y*230.0 - uTime*1.5);
          float scan = exp(-pow((vW.y - uScan)/0.018, 2.0));
          float focus = exp(-pow((vW.y - uFocusY)/0.09, 2.0));
          vec3 col = uA*(0.06 + 0.10*lines) + mix(uA, uB, fr)*fr*1.05 + uB*scan*0.9 + uB*focus*0.12;
          float a = clamp(0.035 + 0.05*lines + fr*0.85 + scan*0.55 + focus*0.08, 0.0, 1.0);
          gl_FragColor = vec4(col, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide
    });
  }

  function glowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(180,220,255,.6)'); r.addColorStop(1, 'rgba(47,127,193,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  }

  /* ---------- organs ---------- */
  function organMat(hex) {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false });
    m.userData.base = new THREE.Color(hex); return m;
  }
  function ellMesh(r, mat, seg = 24) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * .7)), mat); m.scale.set(r[0], r[1], r[2]); return m; }

  function buildOrgans() {
    const O = {}; const grp = new THREE.Group();
    const add = (key, obj) => { (O[key] = O[key] || []).push(obj); grp.add(obj); return obj; };
    // brain with folds
    const bg = new THREE.SphereGeometry(1, 48, 32); const bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
      const n = 1 + 0.045 * Math.sin(x * 14 + Math.sin(y * 9) * 2) * Math.sin(z * 12 + y * 6) - (Math.abs(x) < 0.08 && y > 0 ? 0.06 : 0);
      bp.setXYZ(i, x * n, y * n, z * n); }
    bg.computeVertexNormals();
    const brain = new THREE.Mesh(bg, organMat('#9cc8f0')); brain.scale.set(0.07, 0.058, 0.083); brain.position.set(0, 1.66, -0.005); add('cabeca', brain);
    // eyes
    [-1, 1].forEach(s => { const e = ellMesh([0.012, 0.012, 0.012], organMat('#e8f4ff'), 12); e.position.set(0.032 * s, 1.632, 0.082); add('olhos', e); });
    // ears / nose / throat
    [-1, 1].forEach(s => { const e = ellMesh([0.012, 0.024, 0.014], organMat('#9cc8f0'), 12); e.position.set(0.082 * s, 1.625, 0.0); add('orl', e); });
    const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.1, 12), organMat('#9cc8f0')); throat.position.set(0, 1.52, 0.012); add('orl', throat);
    // mouth / teeth arc
    const teeth = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 24, Math.PI), organMat('#ffffff')); teeth.rotation.x = Math.PI / 2; teeth.rotation.z = Math.PI; teeth.position.set(0, 1.575, 0.055); teeth.scale.set(1, 1.15, 1); add('boca', teeth);
    // thyroid
    [-1, 1].forEach(s => { const t = ellMesh([0.014, 0.02, 0.01], organMat('#7fb5e6'), 12); t.position.set(0.014 * s, 1.475, 0.04); add('tiroide', t); });
    // lungs
    [-1, 1].forEach(s => { const l = ellMesh([0.068, 0.12, 0.068], organMat('#8fc0ec'), 28); l.position.set(0.075 * s, 1.29, 0.0); l.rotation.z = 0.08 * s; add('pulmoes', l); });
    const trachea = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 10), organMat('#8fc0ec')); trachea.position.set(0, 1.42, 0.005); add('pulmoes', trachea);
    // heart
    const heart = new THREE.Group();
    const h1 = ellMesh([0.035, 0.04, 0.035], organMat('#ff5f6d'), 24); h1.position.set(-0.012, 0.012, 0);
    const h2 = ellMesh([0.032, 0.036, 0.032], organMat('#ff5f6d'), 24); h2.position.set(0.016, 0.014, 0);
    const h3 = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.07, 24), organMat('#ff5f6d')); h3.rotation.z = Math.PI; h3.position.set(0.004, -0.03, 0);
    heart.add(h1, h2, h3); heart.rotation.z = 0.45; heart.position.set(0.022, 1.25, 0.045); add('coracao', heart);
    // liver, stomach, intestines
    const liver = ellMesh([0.095, 0.05, 0.06], organMat('#a9cff2'), 24); liver.position.set(-0.05, 1.14, 0.02); liver.rotation.z = -0.2; add('digestivo', liver);
    const stomach = ellMesh([0.05, 0.045, 0.04], organMat('#a9cff2'), 20); stomach.position.set(0.06, 1.12, 0.04); stomach.rotation.z = 0.6; add('digestivo', stomach);
    const colon = [V3(-0.085, 0.975, 0.03), V3(-0.09, 1.04, 0.035), V3(-0.08, 1.075, 0.045), V3(0, 1.08, 0.055), V3(0.08, 1.075, 0.045), V3(0.09, 1.04, 0.035), V3(0.08, 0.98, 0.03), V3(0.03, 0.955, 0.03)];
    add('digestivo', new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(colon), 120, 0.016, 10, false), organMat('#a9cff2')));
    const si = []; for (let r = 0; r < 5; r++) { const y = 1.05 - r * 0.018; const dir = r % 2 ? -1 : 1;
      for (let i = 0; i <= 6; i++) { const t = i / 6; si.push(V3(dir * (-0.06 + t * 0.12), y + Math.sin(t * Math.PI * 3) * 0.006, 0.055 + Math.cos(t * Math.PI * 2 + r) * 0.01)); } }
    add('digestivo', new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(si), 300, 0.0085, 8, false), organMat('#a9cff2')));
    // kidneys + bladder
    [-1, 1].forEach(s => { const kd = ellMesh([0.024, 0.042, 0.022], organMat('#7fb5e6'), 16); kd.position.set(0.062 * s, 1.08, -0.045); kd.rotation.z = -0.15 * s; add('rins', kd); });
    const bladder = ellMesh([0.032, 0.026, 0.028], organMat('#7fb5e6'), 16); bladder.position.set(0, 0.89, 0.04); add('rins', bladder);
    // uterus
    const ut = ellMesh([0.03, 0.035, 0.022], organMat('#ffb3c7'), 16); ut.position.set(0, 0.935, 0.015); add('mulher', ut);
    // skeleton hints: spine, ribs, knees
    const boneMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#cfe6ff'), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 24; i++) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 8), boneMat); v.position.set(0, 0.97 + i * 0.022, -0.06 + Math.sin(i / 23 * Math.PI) * 0.012); grp.add(v); }
    for (let i = 0; i < 9; i++) {
      const y0 = 1.39 - i * 0.03, rx = 0.118 + Math.sin((i + 1) / 10 * Math.PI) * 0.03, rz = 0.085 + Math.sin((i + 1) / 10 * Math.PI) * 0.012;
      [-1, 1].forEach(sd => { const pts = [];
        for (let k = 0; k <= 16; k++) { const th = (0.1 + 0.86 * k / 16) * Math.PI; pts.push(V3(sd * rx * Math.sin(th), y0 - 0.045 * (1 + Math.cos(th)) / 2, rz * Math.cos(th) - 0.005)); }
        grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.0035, 5, false), boneMat)); });
    }
    [-1, 1].forEach(s => { const kn = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 8, 32), boneMat); kn.rotation.x = Math.PI / 2; kn.position.set(0.098 * s, 0.5, 0.012); add('ossos', kn);
      const kc = ellMesh([0.03, 0.03, 0.03], organMat('#cfe6ff'), 12); kc.position.set(0.098 * s, 0.5, 0.03); add('ossos', kc); });
    // skin marker: forearm patch
    const skin = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.004, 8, 32), boneMat); skin.position.set(-0.246, 1.0, 0.0); skin.rotation.set(Math.PI / 2, 0, 0.1); add('pele', skin);
    return { grp, O, heart };
  }

  /* ---------- mount ---------- */
  function mount(el, opts) {
    const REG = opts.regions; const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvas = document.createElement('canvas'); canvas.className = 'anat-canvas'; el.appendChild(canvas);
    const layer = document.createElement('div'); layer.className = 'anat-hotspots'; el.appendChild(layer);
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { el.classList.add('anat-nogl'); return null; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.outputEncoding = THREE.sRGBEncoding;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dl = new THREE.DirectionalLight(0xbfe3ff, 0.9); dl.position.set(1, 2, 3); scene.add(dl);

    const figure = new THREE.Group(); scene.add(figure);
    const t0 = performance.now();
    const holo = holoMaterial();
    const tex = glowTexture();
    const points = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.012, map: tex, color: new THREE.Color('#bfe3ff'), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    points.renderOrder = 3; figure.add(points);
    let built = 0;
    buildBody(bodyGeo => {
      const bodyMesh = new THREE.Mesh(bodyGeo, holo); bodyMesh.renderOrder = 2; figure.add(bodyMesh);
      const bp = bodyGeo.attributes.position, stepP = Math.max(1, Math.floor(bp.count / 2600)); const pp = [];
      for (let i = 0; i < bp.count; i += stepP) pp.push(bp.getX(i), bp.getY(i), bp.getZ(i));
      points.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
      built = performance.now(); el.classList.add('anat-ready');
      console.log('[anatomy] body ready in', Math.round(built - t0), 'ms,', bp.count, 'verts');
    });
    const organs = buildOrgans(); figure.add(organs.grp);
    // platform
    const plat = new THREE.Group(); scene.add(plat);
    const ringMat = (o) => new THREE.MeshBasicMaterial({ color: new THREE.Color('#5aa8ec'), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const r1 = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.345, 96), ringMat(0.9)); const r2 = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.402, 96, 1, 0, Math.PI * 1.3), ringMat(0.6));
    const r3 = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.34, 96), ringMat(0.08));
    [r1, r2, r3].forEach(r => { r.rotation.x = -Math.PI / 2; plat.add(r); });
    const scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.0025, 6, 96), ringMat(0.7)); scanRing.rotation.x = Math.PI / 2; scene.add(scanRing);

    // hotspots
    const spots = REG.map(r => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'anat-spot'; b.dataset.id = r.id;
      b.setAttribute('aria-label', r.title); b.innerHTML = '<span class="dot"></span><span class="tip">' + r.short + '</span>';
      b.addEventListener('click', () => select(r.id, true)); layer.appendChild(b);
      return { r, b, p: V3(r.pos[0], r.pos[1], r.pos[2]) };
    });

    let W = 1, H = 1;
    function size() { const r = el.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); }
    size(); new ResizeObserver(size).observe(el);

    // interaction: drag to rotate
    let rotY = 0, rotV = 0, drag = false, lx = 0, idle = 0;
    canvas.addEventListener('pointerdown', e => { drag = true; lx = e.clientX; canvas.setPointerCapture(e.pointerId); idle = 0; });
    canvas.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - lx; lx = e.clientX; rotV = dx * 0.008; rotY += rotV; });
    const end = () => { drag = false; }; canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

    // camera focus
    const cam = { ty: 0.9, d: 4.1, x: 0 }, camT = { ty: 0.9, d: 4.1, x: 0 };
    let selected = null;
    function select(id, user) {
      selected = id; const r = REG.find(q => q.id === id);
      spots.forEach(s => s.b.classList.toggle('on', s.r.id === id));
      if (r) { camT.ty = r.pos[1]; camT.d = r.zoom || 1.9; camT.x = 0; holo.uniforms.uFocusY.value = r.pos[1];
        // turn the body so the region faces the viewer
        if (r.face !== undefined) { targetRot = r.face; }
      } else { camT.ty = 0.9; camT.d = 4.1; holo.uniforms.uFocusY.value = -10; }
      Object.entries(organs.O).forEach(([k, arr]) => arr.forEach(m => { const ms = m.isGroup ? m.children : [m];
        ms.forEach(mm => { const mt = mm.material; if (!mt || !mt.userData.base) return;
          const on = k === id; mt.opacity = on ? 0.9 : (id ? 0.16 : 0.42);
          const bl = on ? THREE.NormalBlending : THREE.AdditiveBlending; if (mt.blending !== bl) { mt.blending = bl; mt.needsUpdate = true; }
          mt.color.copy(mt.userData.base); if (on && k !== 'coracao') mt.color.lerp(new THREE.Color('#7fd0ff'), 0.45); }); }));
      if (opts.onSelect) opts.onSelect(id, user);
    }
    let targetRot = null;
    function reset() { select(null); targetRot = 0; }

    let visible = true, running = false, last = performance.now(), time = 0;
    new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !running) { running = true; last = performance.now(); requestAnimationFrame(loop); } }, { rootMargin: '120px' }).observe(el);
    const v = V3(0, 0, 0), camDir = V3();
    function loop(now) {
      if (!visible) { running = false; return; }
      const dt = Math.min((now - last) / 1000, 0.05); last = now; if (!reduce) time += dt;
      idle += dt;
      if (targetRot !== null) { rotY += (targetRot - rotY) * (1 - Math.pow(0.02, dt)); if (Math.abs(targetRot - rotY) < 0.002) targetRot = null; }
      else if (!drag) { rotV *= Math.pow(0.04, dt); rotY += rotV; if (idle > 2 && !selected && !reduce) rotY += (Math.sin(time * 0.35) * 0.45 - rotY) * dt * 0.6; }
      figure.rotation.y = rotY;
      const k = 1 - Math.pow(0.03, dt);
      cam.ty += (camT.ty - cam.ty) * k; cam.d += (camT.d - cam.d) * k;
      camera.position.set(Math.sin(0) * cam.d, cam.ty + 0.05, cam.d); camera.lookAt(0, cam.ty, 0);
      // scanner
      const sy = 0.02 + (0.5 + 0.5 * Math.sin(time * 0.7)) * 1.74; holo.uniforms.uScan.value = sy; holo.uniforms.uTime.value = time;
      scanRing.position.y = sy; scanRing.scale.setScalar(sy > 1.45 ? 0.45 : sy > 1.3 ? 0.75 : 1); scanRing.material.opacity = 0.5;
      r2.rotation.z = time * 0.4; r1.rotation.z = -time * 0.2;
      const beat = (time * 1.15) % 1; const b = 1 + 0.08 * (Math.exp(-Math.pow((beat - 0.1) / 0.05, 2)) + 0.6 * Math.exp(-Math.pow((beat - 0.28) / 0.05, 2)));
      organs.heart.scale.setScalar(b);
      points.material.opacity = 0.45 + 0.1 * Math.sin(time * 2);
      renderer.render(scene, camera);
      // hotspots
      camera.getWorldDirection(camDir);
      for (const s of spots) {
        v.copy(s.p).applyAxisAngle(V3(0, 1, 0), rotY);
        const sp = v.clone().project(camera);
        const x = (sp.x * 0.5 + 0.5) * W, y = (-sp.y * 0.5 + 0.5) * H;
        const vis = sp.z < 1 && x > -20 && x < W + 20 && y > -20 && y < H + 20;
        s.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        s.b.style.opacity = vis && built ? 1 : 0;
        s.b.tabIndex = vis ? 0 : -1;
      }
      requestAnimationFrame(loop);
    }
    return { select, reset, zoomOut: reset };
  }

  window.MedicrossAnatomy = { mount };
})();
