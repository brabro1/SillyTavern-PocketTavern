// The phone and the computer screen in the banner: modelled, lit and drawn with three.js, with the README's pictures on them.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const canvas = document.getElementById('devices');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
// Drawn at twice the size and scaled down, so thin metal edges stay smooth.
renderer.setPixelRatio(Math.max(4, devicePixelRatio * 2));
renderer.setSize(1280, 640, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 2, 0.1, 100);
camera.position.set(0, 0, 30);

// A photographer's room: black, with a large soft panel above, a narrow one at the side, and a warm lamp low on the right.
const studio = new THREE.Scene();
studio.background = new THREE.Color(0x050505);
const panel = (color, power, w, h, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
};
panel(0xffffff, 9, 16, 5, -2, 9, 4);
panel(0xf1f4ff, 8, 4, 14, -10, 1, 1);
panel(0xffa94d, 14, 5, 10, 9, -5, 1);
panel(0xffa94d, 8, 14, 3, 2, -9, 3);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studio, 0.02).texture;

const sun = new THREE.DirectionalLight(0xffffff, 0.6);
sun.position.set(-6, 12, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.radius = 14;
sun.shadow.blurSamples = 25;
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
scene.add(sun);

const roundedRect = (w, h, r) => {
    const shape = new THREE.Shape(), x = -w / 2, y = -h / 2;
    shape.moveTo(x + r, y).lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0).lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2)
        .lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI).lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    return shape;
};
const slab = (w, h, r, depth, bevel, material) => {
    const geometry = new THREE.ExtrudeGeometry(roundedRect(w - bevel * 2, h - bevel * 2, r - bevel), { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 12, curveSegments: 48 });
    geometry.translate(0, 0, -depth / 2 + bevel);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
};
const flat = (w, h, r, material) => {
    const geometry = new THREE.ShapeGeometry(roundedRect(w, h, r), 48);
    const place = geometry.attributes.position, uv = geometry.attributes.uv;
    for (let i = 0; i < place.count; i++) uv.setXY(i, place.getX(i) / w + 0.5, place.getY(i) / h + 0.5);
    return new THREE.Mesh(geometry, material);
};
const picture = async name => {
    const texture = await new THREE.TextureLoader().loadAsync(`/screenshots/${name}.jpg`);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
};
const metal = new THREE.MeshStandardMaterial({ color: 0xb9b6b1, metalness: 1, roughness: 0.3 });
const black = new THREE.MeshPhysicalMaterial({ color: 0x050506, metalness: 0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.5 });
// What glass adds over a screen: only its reflections.
const glass = new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.06, transparent: true, opacity: 0.07, envMapIntensity: 1.5 });

/** A device `w` wide: a metal body, a black border of glass, the picture, and the glass's shine. */
async function device(name, { w, ratio, r, depth, border, edge }) {
    const h = w * ratio, group = new THREE.Group();
    group.add(slab(w, h, r, depth, edge, metal));
    const face = flat(w - edge * 1.5, h - edge * 1.5, r - edge * 0.75, black);
    face.position.z = depth / 2 + 0.002;
    const screen = flat(w - border * 2, h - border * 2, r - border, new THREE.MeshBasicMaterial({ map: await picture(name), toneMapped: false }));
    screen.position.z = depth / 2 + 0.006;
    const shine = flat(w - edge * 1.5, h - edge * 1.5, r - edge * 0.75, glass);
    shine.position.z = depth / 2 + 0.01;
    group.add(face, screen, shine);
    return group;
}

const b = 0.13;
const phone = await device('picture-first', { w: 3.5, ratio: (844 / 390 * (3.5 - b * 2) + b * 2) / 3.5, r: 0.56, depth: 0.38, border: b, edge: 0.05 });
for (const [side, y, long] of [[1, 1.2, 0.9], [-1, 1.6, 0.5], [-1, 0.9, 0.5]]) {
    const button = new THREE.Mesh(new RoundedBoxGeometry(0.08, long, 0.13, 4, 0.03), metal);
    button.position.set(side * 1.76, y, 0);
    phone.add(button);
}
const computer = await device('desktop-chat', { w: 13.2, ratio: (900 / 1440 * 12.92 + 0.28) / 13.2, r: 0.3, depth: 0.22, border: 0.14, edge: 0.05 });

const turn = new THREE.Euler(-0.30, -0.42, 0.13);
computer.rotation.copy(turn);
computer.position.set(8.6, 1.5, -3.6);
phone.rotation.copy(turn);
phone.scale.setScalar(1.13);
phone.position.set(2.75, -0.3, 2.6);
scene.add(computer, phone);
renderer.render(scene, camera);
document.body.dataset.ready = '1';
