// The banner's scene, modelled, lit and drawn with three.js: a laptop and a phone at night on a dark polished table,
// with the README's pictures on them and sparks from Seraphina's lanterns in the air.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

const WIDTH = 1280, HEIGHT = 640;
RectAreaLightUniformsLib.init();
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
// Drawn at twice the size and scaled down, so thin metal edges stay smooth.
renderer.setPixelRatio(devicePixelRatio * 2);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(19.6, WIDTH / HEIGHT, 0.1, 100);
camera.position.set(0, 3.9, 30);
camera.lookAt(0, 3.05, 0);

// A dark room: a soft panel above, a narrow cool one on the left, and a warm lamp behind on the right that draws the edges.
const studio = new THREE.Scene();
studio.background = new THREE.Color(0x040405);
const panel = (color, power, w, h, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
};
panel(0xffffff, 10, 16, 3, -2, 10, -2);
panel(0xdfe8ff, 22, 3, 14, -10, 2, -2);
panel(0xffb877, 26, 4, 12, 10, 2, -4);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studio, 0.02).texture;

const lamp = new THREE.DirectionalLight(0xfff1e0, 0.5);
lamp.position.set(-5, 14, 8);
lamp.castShadow = true;
lamp.shadow.mapSize.set(4096, 4096);
lamp.shadow.radius = 10;
Object.assign(lamp.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
scene.add(lamp);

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
    return prepared(texture);
};
const prepared = texture => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
};
/** A phone's whole screen: the app's picture between the phone's own strips, with the time, the camera and the home bar. */
const TOP = 46, BOTTOM = 22;
const phonePicture = async name => {
    const { image } = await picture(name), scale = image.width / 390, canvas = document.createElement('canvas'), ink = canvas.getContext('2d');
    canvas.width = image.width;
    canvas.height = image.height + (TOP + BOTTOM) * scale;
    ink.drawImage(image, 0, 0, image.width, 1, 0, 0, image.width, TOP * scale + 1);
    ink.drawImage(image, 0, image.height - 2, image.width, 1, 0, TOP * scale + image.height - 1, image.width, BOTTOM * scale + 1);
    ink.drawImage(image, 0, TOP * scale);
    ink.scale(scale, scale);
    ink.fillStyle = '#f5f3ef';
    await document.fonts.load("600 15px 'Hanken Grotesk'");
    ink.font = "600 15px 'Hanken Grotesk'";
    ink.fillText('9:08', 34, 32);
    ink.beginPath();
    ink.roundRect(332, 20.5, 23, 12, 3.5);
    ink.roundRect(356.5, 24.5, 1.8, 4, 1);
    ink.fill();
    ink.beginPath();
    ink.roundRect(130, 844 + TOP + BOTTOM - 11, 130, 4.5, 2.25);
    ink.fill();
    ink.fillStyle = '#000';
    ink.beginPath();
    ink.arc(195, 26, 9, 0, 7);
    ink.fill();
    return prepared(new THREE.CanvasTexture(canvas));
};
const metal = new THREE.MeshStandardMaterial({ color: 0x77767a, metalness: 1, roughness: 0.32 });
// The keyboard keeps to the shade: it takes only a part of the room's light (`envMapIntensity` counts only with its own `envMap`).
const envMap = scene.environment;
const deckMetal = new THREE.MeshStandardMaterial({ color: 0x3a3a3f, metalness: 0.9, roughness: 0.42, envMap, envMapIntensity: 0.45 });
const keyCap = new THREE.MeshStandardMaterial({ color: 0x141417, roughness: 0.6, envMap, envMapIntensity: 0.3 });
const keyBlack = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, metalness: 0, roughness: 0.6, envMap, envMapIntensity: 0.15 });
const black = new THREE.MeshPhysicalMaterial({ color: 0x050506, metalness: 0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.5 });
// What glass adds over a screen: only its reflections.
const glass = new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.06, transparent: true, opacity: 0.06, envMapIntensity: 1.5 });

/** A screen `w` wide: a metal body, a black border of glass, the picture, and the glass's shine. It stands on its lower edge. */
function display(map, { w, ratio, r, depth, border, edge }) {
    const h = (w - border * 2) * ratio + border * 2, group = new THREE.Group();
    const face = flat(w - edge * 1.5, h - edge * 1.5, r - edge * 0.75, black);
    face.position.z = depth / 2 + 0.002;
    const screen = flat(w - border * 2, h - border * 2, Math.max(0.05, r - border), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    screen.position.z = depth / 2 + 0.008;
    const shine = flat(w - edge * 1.5, h - edge * 1.5, r - edge * 0.75, glass);
    shine.position.z = depth / 2 + 0.014;
    group.add(slab(w, h, r, depth, edge, metal), face, screen, shine);
    for (const part of group.children) part.position.y = h / 2;
    group.userData.h = h;
    return group;
}

async function laptop() {
    const group = new THREE.Group(), w = 10, d = 6.5, thick = 0.24;
    const base = slab(w, d, 0.42, thick, 0.06, deckMetal);
    base.rotation.x = -Math.PI / 2;
    base.position.y = thick / 2 + 0.05;
    group.add(base);
    const top = thick + 0.05;
    const well = flat(w - 1.1, 2.9, 0.12, keyBlack);
    well.rotation.x = -Math.PI / 2;
    well.position.set(0, top + 0.003, -1.35);
    group.add(well);
    const rows = [Array(14).fill(1), [...Array(13).fill(1), 1.6], [1.6, ...Array(13).fill(1)], [1.9, ...Array(11).fill(1), 1.9], [2.4, ...Array(10).fill(1), 2.4], [1, 1, 1, 1.3, 5.6, 1.3, 1, 1, 1, 1]];
    rows.forEach((row, line) => {
        const unit = (w - 1.24) / row.reduce((sum, size) => sum + size);
        let x = -(w - 1.24) / 2;
        for (const size of row) {
            const key = new THREE.Mesh(new RoundedBoxGeometry(size * unit - 0.07, 0.07, 0.4, 3, 0.03), keyCap);
            key.position.set(x + size * unit / 2, top + 0.03, -2.53 + line * 0.472);
            key.receiveShadow = true;
            group.add(key);
            x += size * unit;
        }
    });
    const pad = flat(3.9, 2.35, 0.14, new THREE.MeshStandardMaterial({ color: 0x303035, metalness: 0.9, roughness: 0.36, envMap, envMapIntensity: 0.45 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, top + 0.004, 1.65);
    group.add(pad);
    const lid = display(await picture('desktop'), { w, ratio: 900 / 1440, r: 0.36, depth: 0.14, border: 0.16, edge: 0.045 });
    lid.position.set(0, top + 0.02, -d / 2 + 0.1);
    lid.rotation.x = -0.2;
    // The picture lights the keys below it.
    const glow = new THREE.RectAreaLight(0x9fb9c4, 1.1, w - 0.6, 5.6);
    glow.position.set(0, 3.1, 0.12);
    glow.rotation.y = Math.PI;
    lid.add(glow);
    group.add(lid);
    return group;
}

async function phone() {
    const w = 3, border = 0.11, group = display(await phonePicture('picture-first'), { w, ratio: (844 + TOP + BOTTOM) / 390, r: 0.5, depth: 0.32, border, edge: 0.05 });
    const middle = group.userData.h / 2;
    for (const [side, y, long] of [[1, 1.05, 0.8], [-1, 1.4, 0.44], [-1, 0.8, 0.44]]) {
        const button = new THREE.Mesh(new RoundedBoxGeometry(0.07, long, 0.11, 4, 0.03), metal);
        button.position.set(side * (w / 2 + 0.01), middle + y, 0);
        group.add(button);
    }
    return group;
}

const computer = await laptop();
computer.position.set(5.5, 0, -3.2);
computer.rotation.y = -0.36;
const handset = await phone();
handset.position.set(0.75, 0.05, 4.2);
handset.rotation.set(-0.06, 0.3, 0);
handset.scale.setScalar(0.87);
const world = new THREE.Group();
world.add(computer, handset);
scene.add(world);

const show = id => {
    const canvas = document.getElementById(id);
    canvas.width = renderer.domElement.width;
    canvas.height = renderer.domElement.height;
    canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
};
renderer.render(scene, camera);
show('devices');
// The table is polished: the same things upside down, which the page blurs and fades with distance.
world.scale.y = -1;
renderer.render(scene, camera);
show('reflection');

// Sparks: fine dust everywhere, warm sparks around the devices, and a few near the lens and out of focus.
let seed = 11;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const bell = () => (random() + random() + random()) / 1.5 - 1;
const layer = id => {
    const canvas = document.getElementById(id), scale = devicePixelRatio * 2;
    canvas.width = WIDTH * scale;
    canvas.height = HEIGHT * scale;
    const ink = canvas.getContext('2d');
    ink.scale(scale, scale);
    ink.globalCompositeOperation = 'lighter';
    return ink;
};
const spark = (ink, x, y, size, power) => {
    const halo = ink.createRadialGradient(x, y, 0, x, y, size * 7);
    halo.addColorStop(0, `rgba(255,176,92,${0.42 * power})`);
    halo.addColorStop(0.3, `rgba(255,150,70,${0.12 * power})`);
    halo.addColorStop(1, 'rgba(255,140,60,0)');
    ink.fillStyle = halo;
    ink.fillRect(x - size * 7, y - size * 7, size * 14, size * 14);
    ink.fillStyle = `rgba(255,232,200,${power})`;
    ink.beginPath();
    ink.ellipse(x, y, size, size * (0.75 + random() * 0.6), random() * 3, 0, 7);
    ink.fill();
};
const bokeh = (ink, x, y, size, power) => {
    const disc = ink.createRadialGradient(x, y, size * 0.2, x, y, size);
    disc.addColorStop(0, `rgba(255,184,108,${power})`);
    disc.addColorStop(0.55, `rgba(255,180,104,${0.8 * power})`);
    disc.addColorStop(1, 'rgba(255,170,90,0)');
    ink.fillStyle = disc;
    ink.beginPath();
    ink.arc(x, y, size, 0, 7);
    ink.fill();
};
const behind = layer('behind'), front = layer('front');
for (let i = 0; i < 260; i++) {
    const x = random() * WIDTH, near = Math.min(1, Math.max(0.15, (x - 260) / 700));
    behind.fillStyle = `rgba(255,236,214,${(0.05 + random() * 0.28) * near})`;
    behind.beginPath();
    behind.arc(x, random() * 560, 0.3 + random() * 0.6, 0, 7);
    behind.fill();
}
for (let i = 0; i < 70; i++) spark(behind, 880 + bell() * 460, 250 + bell() * 270, 0.5 + random() ** 2 * 1.5, 0.35 + random() * 0.6);
for (let i = 0; i < 11; i++) bokeh(behind, 900 + bell() * 420, 170 + bell() * 190, 4 + random() * 12, 0.08 + random() * 0.14);
for (const [x, y, size, power] of [[530, 410, 1.9, 1], [502, 262, 1.1, 0.8], [556, 128, 1.5, 0.9], [806, 536, 1.7, 1], [935, 578, 1.2, 0.7], [1236, 520, 1.9, 1], [1180, 74, 1.4, 0.9], [488, 520, 1.1, 0.7], [800, 82, 1.4, 0.9], [1090, 556, 1, 0.7]]) spark(front, x, y, size, power);
for (const [x, y, size, power] of [[508, 590, 30, 0.13], [1238, 598, 44, 0.16], [1262, 120, 20, 0.16]]) bokeh(front, x, y, size, power);

// Film grain, which also keeps the dark tones from showing steps.
const grain = document.getElementById('grain'), noise = grain.getContext('2d');
grain.width = WIDTH * devicePixelRatio;
grain.height = HEIGHT * devicePixelRatio;
const dots = noise.createImageData(grain.width, grain.height);
for (let i = 0; i < dots.data.length; i += 4) {
    dots.data[i] = dots.data[i + 1] = dots.data[i + 2] = random() * 255;
    dots.data[i + 3] = 4;
}
noise.putImageData(dots, 0, 0);
document.body.dataset.ready = '1';
