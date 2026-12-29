import * as THREE from 'three';
import {poseAt} from './pose.mjs';

export function makeWebGLRenderer(canvas) {
  return new THREE.WebGLRenderer({canvas, alpha: false, antialias: true, preserveDrawingBuffer: true});
}

export function buildScene(renderer, width, height, fps) {
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x0b121d);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b121d, 15, 30);
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
  const ambient = new THREE.HemisphereLight(0xddfdf4, 0x594a76, 2.2);
  const key = new THREE.DirectionalLight(0xffe6cc, 3.2);
  key.position.set(3, 5, 6);
  scene.add(ambient, key);
  const grid = new THREE.GridHelper(35, 40, 0x466775, 0x223643);
  grid.position.y = -1.35;
  scene.add(grid);
  const group = new THREE.Group();
  scene.add(group);

  const coreGeometry = new THREE.IcosahedronGeometry(0.65, 1);
  const coreMaterial = new THREE.MeshStandardMaterial({color: 0x83ffcc, roughness: 0.28, metalness: 0.26});
  const core = new THREE.Mesh(coreGeometry, coreMaterial);
  group.add(core);
  const ringGeometry = new THREE.TorusGeometry(1.34, 0.055, 12, 72);
  const rings = [0x6ab8fa, 0x8befbf, 0xfebd81].map((color, i) => {
    const material = new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: 0.22, roughness: 0.42});
    const mesh = new THREE.Mesh(ringGeometry, material);
    mesh.scale.setScalar(1 + i * 0.18);
    group.add(mesh);
    return {mesh, material};
  });

  function draw(frame) {
    const p = poseAt(frame, fps);
    core.rotation.set(p.corePitch, p.coreYaw, 0.2);
    group.position.y = p.bob;
    rings.forEach(({mesh}, i) => mesh.rotation.set(p.ringPitch + i * 0.9, p.ringYaw - i * 0.63, 0.28 * i));
    camera.position.set(p.camX, 2.55, p.camZ);
    camera.lookAt(0, 0.12, 0);
    renderer.render(scene, camera);
  }

  return {draw, dispose() {
    coreGeometry.dispose(); coreMaterial.dispose(); ringGeometry.dispose();
    rings.forEach(({material}) => material.dispose());
    grid.dispose();
    renderer.dispose();
  }};
}

