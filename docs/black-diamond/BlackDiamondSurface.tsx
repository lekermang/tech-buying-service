import { Component, Suspense, useMemo, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Mesh } from "three";

const BASE = "/games/black-diamond";

class AssetBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) {
    console.warn("[Black Diamond] Model unavailable:", error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Model({ file, shadow = false }: { file: string; shadow?: boolean }) {
  const { scene } = useGLTF(`${BASE}/${file}`);
  const model = useMemo(() => {
    const instance = scene.clone(true);
    instance.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = shadow;
        object.receiveShadow = true;
      }
    });
    return instance;
  }, [scene, shadow]);
  return <primitive object={model} dispose={null} />;
}

/**
 * Mount inside the existing ArenaRig, NOT in a second Canvas.
 * The model surface is at Three.js y=0. Existing cards stay interactive.
 * Keep the existing ArenaSurface as a fallback while loading/on errors.
 */
export default function BlackDiamondSurface({
  fallback,
  showHall = true,
}: {
  fallback: ReactNode;
  showHall?: boolean;
}) {
  const { width, height } = useThree((s) => s.size);
  const aspect = width / Math.max(1, height);
  const stretch = Math.min(1.48, Math.max(1, aspect / 1.53));
  const desktop = showHall && width >= 820 && height >= 420 && aspect >= 1.35;
  return (
    <>
      {desktop && (
        <AssetBoundary fallback={null}>
          <Suspense fallback={null}>
            <group scale={[stretch, 1, 1]}>
              <Model file="black-diamond-hall.glb" />
            </group>
          </Suspense>
        </AssetBoundary>
      )}
      <AssetBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <group scale={[stretch, 1, 1]}>
            <Model file="black-diamond-table.glb" shadow />
          </group>
        </Suspense>
      </AssetBoundary>
    </>
  );
}
