import { Mesh, MeshStandardMaterial, NearestFilter, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

export const loadModel = async (name: string): Promise<Object3D> => {
  const { scene } = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
    const { material } = object;
    if (!(material instanceof MeshStandardMaterial)) return;
    material.roughness = 1;
    material.metalness = 0;
    if (material.map) material.map.magFilter = NearestFilter;
  });
  return scene;
};
