import { AtomOrb } from "./Orb";
import "./orb.css";

export default function ReliseiiBrain() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "radial-gradient(ellipse at 50% 30%, #17181b, #07090e 70%)",
        color: "#e8edf7",
        fontFamily: "Manrope, sans-serif",
        padding: 24,
        textAlign: "center",
      }}
    >
      <div>
        <AtomOrb size="brand" />
        <h1 style={{ letterSpacing: "0.28em", fontWeight: 650, marginTop: 24 }}>ATOM</h1>
        <p style={{ color: "#b8b8c2", maxWidth: 420, margin: "12px auto 0" }}>
          Цифровой мозг ATOM. Голос Deep_Voice_Man и студия остаются в действующей сборке Poehali.
        </p>
      </div>
    </main>
  );
}
