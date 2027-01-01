// loads the 3D models (they are packed small, this also unpacks them)
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const loadGLB = name => loader.loadAsync(`models/${name}.glb`);
