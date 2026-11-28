import * as THREE from 'three';
import type { CanonicalModel, HeadMetrics } from '../canonical';

export interface Occluder {
  group: THREE.Group;
  setDebug(on: boolean): void;
}

/**
 * Oclusor invisível: o rosto canônico e uma elipsoide para o crânio são desenhados só no
 * depth buffer, antes da casca, e escondem o que estiver atrás da cabeça.
 */
export function buildOccluder(model: CanonicalModel, metrics: HeadMetrics, scale = 1): Occluder {
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });

  const faceGeometry = model.geometry();
  const face = new THREE.Mesh(faceGeometry, depthOnly);
  face.renderOrder = 0;
  group.add(face);

  const skull = buildSkull(model, metrics);
  skull.material = depthOnly;
  group.add(skull);

  // Visualização do modo debug (ciano e magenta, legíveis para quem confunde verde e vermelho).
  const wire = new THREE.Mesh(
    faceGeometry,
    new THREE.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true, transparent: true, opacity: 0.6 }),
  );
  wire.renderOrder = 2;
  const skullDebug = new THREE.Mesh(
    skull.geometry,
    new THREE.MeshBasicMaterial({ color: 0xff00ff, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  skullDebug.position.copy(skull.position);
  skullDebug.scale.copy(skull.scale);
  skullDebug.renderOrder = 2;
  wire.visible = false;
  skullDebug.visible = false;
  group.add(wire, skullDebug);

  return {
    group,
    setDebug(on: boolean) {
      wire.visible = on;
      skullDebug.visible = on;
    },
  };
}

/**
 * Elipsoide do crânio, centrada na altura dos olhos e no eixo do cilindro. A profundidade é
 * limitada para a frente da elipsoide ficar sempre 0,5 cm atrás da pele.
 */
function buildSkull(model: CanonicalModel, m: HeadMetrics): THREE.Mesh {
  const rx = Math.max(m.halfWidth - 0.2, 1);
  const ry = m.yForehead - m.yEyes + 4;
  const cy = m.yEyes;
  let rz = m.R - 1.5;
  const p = new THREE.Vector3();
  for (let v = 0; v < model.vertexCount; v++) {
    model.point(v, p);
    const u = ((p.x - m.cx) / rx) ** 2 + ((p.y - cy) / ry) ** 2;
    if (u >= 1) continue;
    const limit = (p.z - 0.5 - m.za) / Math.sqrt(1 - u);
    if (limit < rz) rz = limit;
  }
  rz = Math.max(rz, 2);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16));
  skull.scale.set(rx, ry, rz);
  skull.position.set(m.cx, cy, m.za);
  skull.renderOrder = 0;
  return skull;
}
