export const starter = `// Torus knot · change the values in Parameters
const params = {
  radius: 1,
  speed: 0.35,
  color: '#29776f',
  wireframe: false,
};
gui.add(params, 'radius', 0.4, 1.6, 0.05).onChange(update);
gui.add(params, 'speed', 0, 1.5, 0.05);
gui.addColor(params, 'color').onChange(update);
gui.add(params, 'wireframe').onChange(update);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#f6f2e9');
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(4, 3, 6);
const controls = new OrbitControls(camera, renderer.domElement);

const knot = new THREE.Mesh(
  new THREE.TorusKnotGeometry(1.12, 0.34, 180, 24),
  new THREE.MeshStandardMaterial({ roughness: 0.32 })
);
scene.add(knot);
scene.add(new THREE.HemisphereLight(0xffffff, 0xa09a90, 1.7));
const sun = new THREE.DirectionalLight(0xfff6df, 3);
sun.position.set(3, 5, 4);
scene.add(sun);

function update() {
  knot.scale.setScalar(params.radius);
  knot.material.color.set(params.color);
  knot.material.wireframe = params.wireframe;
}
update();

let last = 0;
function draw(time) {
  const seconds = Math.min((time - last) / 1000, 0.05);
  last = time;
  knot.rotation.y += params.speed * seconds;
  renderer.render(scene, camera);
  requestAnimationFrame(draw);
}
draw(0);`;
