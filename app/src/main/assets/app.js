'use strict';
const $ = id => document.getElementById(id);
const view = $('view');
let doc = null, fileName = '', meshes = [], selected = -1, dirty = false;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
view.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x20242c);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100000);
scene.add(new THREE.HemisphereLight(0xffffff, 0x555566, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 0.4);
sun.position.set(1, 2, 1.5);
scene.add(sun);
const box = new THREE.BoxGeometry(1, 1, 1);
const outline = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0xffd400, depthTest: false }));
outline.visible = false;
outline.renderOrder = 1;
scene.add(outline);

const orbit = { target: new THREE.Vector3(), radius: 40, theta: 0.7, phi: 1.1 };
function render() {
  const s = Math.sin(orbit.phi);
  camera.position.set(s * Math.sin(orbit.theta), Math.cos(orbit.phi), s * Math.cos(orbit.theta))
    .multiplyScalar(orbit.radius).add(orbit.target);
  camera.lookAt(orbit.target);
  renderer.render(scene, camera);
}
new ResizeObserver(() => {
  const w = view.clientWidth, h = view.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  render();
}).observe(view);

// Gestures: one finger orbits, two fingers zoom and pan, a tap selects.
const pointers = new Map();
let moved = 0, multi = false;
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  if (!pointers.size) { moved = 0; multi = false; }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size > 1) multi = true;
});
canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  moved += Math.abs(dx) + Math.abs(dy);
  const two = () => [...pointers.values()].slice(0, 2);
  if (pointers.size === 1 && !multi) {
    orbit.theta -= dx * 0.008;
    orbit.phi = Math.min(3.1, Math.max(0.04, orbit.phi - dy * 0.008));
    p.x = e.clientX; p.y = e.clientY;
  } else if (pointers.size >= 2) {
    const [a, b] = two();
    const before = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    p.x = e.clientX; p.y = e.clientY;
    const [c, d] = two();
    const dist = Math.hypot(c.x - d.x, c.y - d.y);
    if (before.d > 0 && dist > 0) orbit.radius = Math.min(50000, Math.max(1, orbit.radius * before.d / dist));
    const scale = orbit.radius / view.clientHeight;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
    orbit.target.addScaledVector(right, -((c.x + d.x) / 2 - before.x) * scale);
    orbit.target.addScaledVector(up, ((c.y + d.y) / 2 - before.y) * scale);
  } else {
    p.x = e.clientX; p.y = e.clientY;
  }
  render();
});
canvas.addEventListener('pointerup', e => {
  pointers.delete(e.pointerId);
  if (!pointers.size && !multi && moved < 10) pick(e.clientX, e.clientY);
});
canvas.addEventListener('pointercancel', e => pointers.delete(e.pointerId));

function pick(x, y) {
  const r = canvas.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), camera);
  const hit = ray.intersectObjects(meshes)[0];
  select(hit ? meshes.indexOf(hit.object) : -1);
}

function updateMesh(i) {
  const p = doc.parts[i], m = meshes[i];
  m.position.fromArray(p.pos);
  if (p.badRotation) m.quaternion.identity(); else m.quaternion.fromArray(p.quat).normalize();
  m.scale.fromArray(p.size);
  m.material.color.setRGB(p.color[0], p.color[1], p.color[2]);
  m.material.opacity = Math.max(p.color[3], 0.15);
  m.material.transparent = p.color[3] < 1;
  m.material.needsUpdate = true;
  if (i === selected) {
    outline.position.copy(m.position); outline.quaternion.copy(m.quaternion); outline.scale.copy(m.scale);
  }
}

const round = n => String(+n.toFixed(3));
function select(i) {
  selected = i;
  $('parts').value = String(i);
  $('fields').hidden = i < 0;
  outline.visible = i >= 0;
  $('msg').textContent = '';
  if (i >= 0) {
    updateMesh(i);
    const p = doc.parts[i];
    const e = new THREE.Euler().setFromQuaternion(meshes[i].quaternion, 'YXZ');
    const values = { pos: p.pos, size: p.size, rot: [e.x, e.y, e.z].map(THREE.MathUtils.radToDeg) };
    document.querySelectorAll('input[data-f]').forEach(el => {
      el.value = round(values[el.dataset.f][+el.dataset.i]);
      el.inputMode = 'text';
    });
    $('color').value = '#' + new THREE.Color(p.color[0], p.color[1], p.color[2]).getHexString(THREE.LinearSRGBColorSpace);
    if (p.badRotation) $('msg').textContent = 'This part has a damaged rotation. It is shown unrotated; edit a rotation box to replace it.';
  }
  render();
}

function commit(field, values) {
  Vrtx.patch(doc.data, doc.parts[selected], field, values);
  dirty = true;
  updateMesh(selected);
  render();
}
document.querySelectorAll('input[data-f]').forEach(el => el.addEventListener('change', () => {
  const f = el.dataset.f;
  const row = [...document.querySelectorAll(`input[data-f="${f}"]`)].map(x => Number(x.value.trim() || NaN));
  if (row.some(n => !Number.isFinite(n) || Math.abs(n) > 1e5) || (f === 'size' && row.some(n => n < 0.001))) {
    select(selected);
    $('msg').textContent = 'Invalid number';
    return;
  }
  if (f === 'rot') {
    const [x, y, z] = row.map(THREE.MathUtils.degToRad);
    commit('quat', new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')).toArray());
    $('msg').textContent = '';
  } else commit(f, row);
}));
$('color').addEventListener('change', () => {
  const rgb = [1, 3, 5].map(k => parseInt($('color').value.slice(k, k + 2), 16) / 255);
  commit('color', [...rgb, doc.parts[selected].color[3]]);
});
$('parts').addEventListener('change', () => select(+$('parts').value));

function fromBase64(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

window.loadFile = (name, base64) => {
  try {
    const next = Vrtx.parse(fromBase64(base64), fzstd.decompress);
    meshes.forEach(m => { scene.remove(m); m.material.dispose(); });
    doc = next; fileName = name; dirty = false;
    meshes = doc.parts.map(() => {
      const m = new THREE.Mesh(box, new THREE.MeshLambertMaterial());
      scene.add(m);
      return m;
    });
    selected = -1;
    meshes.forEach((m, i) => updateMesh(i));
    const list = $('parts');
    list.textContent = '';
    list.add(new Option(`${doc.parts.length} parts: tap one or choose here`, '-1'));
    doc.parts.forEach((p, i) => list.add(new Option(p.name, String(i))));
    const bounds = new THREE.Box3();
    meshes.forEach(m => bounds.expandByObject(m));
    if (meshes.length) {
      bounds.getCenter(orbit.target);
      orbit.radius = Math.max(10, bounds.getSize(new THREE.Vector3()).length() * 1.2);
    }
    $('title').textContent = name;
    $('panel').hidden = false;
    $('save').disabled = false;
    select(-1);
  } catch (e) {
    showError(e.message);
  }
};
window.onSaved = name => { dirty = false; $('msg').textContent = 'Saved ' + name; };
window.showError = text => { $('msg').textContent = 'Error: ' + text; };

$('open').addEventListener('click', () => {
  if (dirty && !confirm('Discard unsaved changes?')) return;
  Android.openFile();
});
$('save').addEventListener('click', () => {
  document.activeElement.blur();
  Android.saveFile(fileName.replace(/\.vrtx$/i, '') + '_edited.vrtx', toBase64(Vrtx.write(doc.data)));
});
$('info').addEventListener('click', () => { $('about').hidden = !$('about').hidden; });
