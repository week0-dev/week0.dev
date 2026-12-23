import { onCleanup, onMount, type JSX } from "solid-js";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export interface ModelVisualizerProps {
  /** URL of the .glb file to load. */
  src: string;
  /** Extra classes for the container (sized via width/height here). */
  class?: string;
  /** Background clear color (CSS hex, e.g. "#111"). Omit for transparent. */
  background?: string;
  /** Per-part color overrides keyed by the glTF node name (= FreeCAD body Label). */
  partColors?: Record<string, string>;
}

export function ModelVisualizer(props: ModelVisualizerProps): JSX.Element {
  let container!: HTMLDivElement;

  onMount(() => {
    const scene = new THREE.Scene();
    if (props.background) scene.background = new THREE.Color(props.background);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 10_000);
    camera.position.set(1, 1, 1);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: !props.background,
    });

    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x444466, 1.0));
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(5, 10, 7);
    scene.add(key);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;

    let frame = 0;
    const tick = () => {
      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(tick);
    };

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = container;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    new GLTFLoader().load(
      props.src,
      (gltf) => {
        // Apply per-part colors (or a neutral default) by node name. Each FreeCAD
        // body ends up as one named group - descendants share its material.
        const palette = props.partColors ?? {};
        const defaultColor = 0x9ca3af;
        gltf.scene.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          let parent: THREE.Object3D | null = o;
          let hex: number | undefined;
          while (parent && hex === undefined) {
            if (parent.name && palette[parent.name] !== undefined) {
              hex = new THREE.Color(palette[parent.name]).getHex();
            }
            parent = parent.parent;
          }
          o.material = new THREE.MeshStandardMaterial({
            color: hex ?? defaultColor,
            metalness: 0.1,
            roughness: 0.6,
          });
        });
        scene.add(gltf.scene);

        // TODO: this is slop, we should instead use a bound unit model
        // and fit the camera fov based on bounding box, not the other way around
        // Frame the model: fit the bounding sphere into the camera's FOV.
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        controls.target.copy(boundingSphere.center);

        const dist =
          boundingSphere.radius / Math.sin((camera.fov / 2) * (Math.PI / 180));

        camera.position
          .copy(boundingSphere.center)
          .add(
            new THREE.Vector3(1, 0.8, 1).normalize().multiplyScalar(dist * 1.2),
          );
        camera.near = Math.max(0.01, boundingSphere.radius / 100);
        camera.far = boundingSphere.radius * 100;
        camera.updateProjectionMatrix();
        controls.update();
      },
      undefined,
      (err) =>
        console.error("[ModelVisualizer] failed to load", props.src, err),
    );

    tick();

    onCleanup(() => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m.dispose();
        }
      });
      renderer.domElement.remove();
    });
  });

  return <div ref={container} class={props.class} />;
}
