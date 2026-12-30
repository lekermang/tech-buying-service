import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { ATOM_SLOGANS } from "./tokens";
import "./tokens.css";
import "./primitives.css";

export function AtomPage({ children, className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={"atom-brand atom-page " + className} {...props}>
      {children}
    </div>
  );
}

export function AtomStack({ children, className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={"atom-stack " + className} {...props}>
      {children}
    </div>
  );
}

export function AtomHeading({
  as: Tag = "h1",
  size = "xl",
  children,
  className = "",
  ...props
}: HTMLAttributes<HTMLHeadingElement> & { as?: "h1" | "h2" | "h3"; size?: "xl" | "lg" }) {
  return (
    <Tag className={"atom-heading atom-heading--" + size + " " + className} {...props}>
      {children}
    </Tag>
  );
}

export function AtomText({ children, className = "", ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={"atom-text " + className} {...props}>
      {children}
    </p>
  );
}

export function AtomSlogan({
  variant = "primary",
  className = "",
}: {
  variant?: keyof typeof ATOM_SLOGANS;
  className?: string;
}) {
  return <p className={"atom-slogan " + className}>{ATOM_SLOGANS[variant]}</p>;
}

export function AtomCard({ children, className = "", ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section className={"atom-card " + className} {...props}>
      {children}
    </section>
  );
}

export function AtomBadge({ children, className = "", ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={"atom-badge " + className} {...props}>
      {children}
    </span>
  );
}

export function AtomButton({
  tone = "primary",
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "ghost" | "voice" }) {
  return (
    <button type="button" className={"atom-btn atom-btn--" + tone + " " + className} {...props}>
      {children}
    </button>
  );
}

export function AtomBrandLockup({ children }: { children?: ReactNode }) {
  return (
    <AtomStack>
      <AtomBadge>ATOM</AtomBadge>
      <AtomSlogan variant="primary" />
      {children}
    </AtomStack>
  );
}
