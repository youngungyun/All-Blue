import { useEffect, useRef, useState } from "react";
import {
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Material } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Angle } from "../api/robots";
import { robotToThreeQuaternion } from "../lib/attitude";

type RobotModelViewerProps = {
  /** 로봇 자세. null이면 회전 없이 둔다(흐리게 보이는 것은 부모가 정한다). */
  angle: Angle | null;
  /** 모델을 불러와 장면에 올리면 부른다. 부모가 모델을 기다리는 동안의 스피너를 걷는다. */
  onReady: () => void;
  /** 모델을 불러오지 못하거나 WebGL을 만들 수 없으면 부른다. 부모가 CSS 상자로 바꿔 보여 준다. */
  onFail: () => void;
};

/** 로봇 3D 모델 주소. `cad/components/rov-3d`에서 만든 glTF(Y-up, 단위 m) */
const MODEL_URL = `${import.meta.env.BASE_URL}models/robot.glb`;

/** 카메라 방향: 오른쪽 앞 위에서 비스듬히 본다(three.js 좌표: x 전방, y 위, z 오른쪽). */
const VIEW_DIRECTION = new Vector3(0.75, 0.55, 1).normalize();

/**
 * 로봇 3D 모델(three.js). `AttitudeViewer`가 지연 로딩으로 불러온다.
 *
 * - 0.5초마다 자세가 바뀌므로 매 프레임 그리지 않고, 자세·크기가 바뀔 때만 한 번 그린다.
 * - 화면에서 사라지면 렌더러와 모델의 GPU 자원을 정리한다.
 */
export default function RobotModelViewer({
  angle,
  onReady,
  onFail,
}: RobotModelViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  /** 장면을 다시 그리는 함수와 모델 회전용 노드. 자세 effect가 쓴다. */
  const sceneRef = useRef<{ render: () => void; pivot: Group } | null>(null);
  const [loaded, setLoaded] = useState(false);
  // 최신 onFail을 effect 밖에서 읽는다(부모가 매번 새 함수를 넘겨도 다시 만들지 않게).
  const onFailRef = useRef(onFail);
  useEffect(() => {
    onFailRef.current = onFail;
  }, [onFail]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      onFailRef.current();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(30, 1, 0.01, 10);
    scene.add(new HemisphereLight(0xdfefff, 0x0b2a40, 2.2));
    const key = new DirectionalLight(0xffffff, 2.4);
    key.position.set(1, 1.5, 1);
    scene.add(key);
    const rim = new DirectionalLight(0x9fd4ff, 1.2);
    rim.position.set(-1, 0.6, -1);
    scene.add(rim);

    const pivot = new Group();
    scene.add(pivot);

    const render = () => renderer.render(scene, camera);
    sceneRef.current = { render, pivot };

    /** 모델이 화면을 채우도록 카메라 거리를 맞춘다. 자세가 바뀌어도 크기가 그대로이도록 외접구 기준으로 잡는다. */
    let radius = 0.3;
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = container;
      if (width === 0 || height === 0) {
        return;
      }
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = width / height;
      const vertical = (camera.fov * Math.PI) / 360;
      const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
      // 외접구는 넉넉한 값이라(긴 몸체의 대각선 기준) 조금 줄여 몸체가 크게 보이게 한다.
      const distance =
        (radius * 0.8) / Math.sin(Math.min(vertical, horizontal));
      camera.position.copy(VIEW_DIRECTION).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      render();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let disposed = false;
    new GLTFLoader().load(
      MODEL_URL,
      (gltf) => {
        if (disposed) {
          return;
        }
        // 모델 중심을 회전 중심(원점)에 맞춘다. 앞 돔과 꼬리 추진기 길이가 달라 관 중심과 다르다.
        const bounds = new Box3().setFromObject(gltf.scene);
        const center = bounds.getCenter(new Vector3());
        gltf.scene.position.sub(center);
        radius = bounds.getSize(new Vector3()).length() / 2;
        pivot.add(gltf.scene);
        setLoaded(true);
        resize();
      },
      undefined,
      () => {
        if (!disposed) {
          onFailRef.current();
        }
      },
    );

    return () => {
      disposed = true;
      observer.disconnect();
      sceneRef.current = null;
      scene.traverse((object) => {
        if (object instanceof Mesh) {
          object.geometry.dispose();
          const materials: Material[] = Array.isArray(object.material)
            ? object.material
            : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => {
    if (loaded) {
      onReady();
    }
  }, [loaded, onReady]);

  // 자세가 바뀌면 모델만 돌리고 한 번 그린다.
  useEffect(() => {
    const current = sceneRef.current;
    if (!current) {
      return;
    }
    if (angle === null) {
      current.pivot.quaternion.identity();
    } else {
      current.pivot.quaternion.set(...robotToThreeQuaternion(angle));
    }
    current.render();
  }, [angle, loaded]);

  return <div ref={containerRef} className="absolute inset-0" />;
}
