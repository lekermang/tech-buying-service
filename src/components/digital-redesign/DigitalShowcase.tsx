import { useEffect, useRef } from "react";
import { mountDigitalShowcase, type DigitalProduct, type DigitalShowcaseProps } from "./digital-showcase.js";
import "./digital-showcase.css";

/** Pure UI adapter: parent retains checkout, authentication, payment and code delivery. */
export default function DigitalShowcase<T extends DigitalProduct>(props: DigitalShowcaseProps<T>) {
  const host = useRef<HTMLDivElement>(null);
  const mounted = useRef<ReturnType<typeof mountDigitalShowcase<T>> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    if (!host.current) return;
    const instance = mountDigitalShowcase(host.current, latest.current);
    mounted.current = instance;
    return () => {
      instance.destroy();
      mounted.current = null;
    };
  }, []);
  useEffect(() => { mounted.current?.update(props); }, [props]);
  return <div ref={host} />;
}
