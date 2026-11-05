import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        // Work Sans no /cliente (variável definida em src/app/cliente/layout.tsx);
        // fora dele a variável não existe e cai na pilha do sistema.
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        aviso: "hsl(var(--aviso))",
        critico: "hsl(var(--critico))",
      },
      keyframes: {
        // Cadeado da etapa do cliente: a alça sobe e gira ao abrir, o nó dá um "estouro" e o
        // modal entra com um leve quique.
        "cadeado-abre": {
          "0%": { transform: "translateY(0) rotate(0deg)" },
          "55%": { transform: "translateY(-4px) rotate(-32deg)" },
          "100%": { transform: "translateY(-3px) rotate(-28deg)" },
        },
        estouro: {
          "0%": { transform: "scale(1)" },
          "45%": { transform: "scale(1.25)" },
          "100%": { transform: "scale(1)" },
        },
        // Trecho da barra que depende do cliente: um halo suave que cresce e some.
        "pulso-cliente": {
          "0%": { boxShadow: "0 0 0 0 rgba(204, 133, 30, 0.45)" },
          "70%": { boxShadow: "0 0 0 7px rgba(204, 133, 30, 0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(204, 133, 30, 0)" },
        },
        "modal-pop": {
          "0%": { opacity: "0", transform: "scale(0.7) translateY(16px)" },
          "60%": { opacity: "1", transform: "scale(1.04) translateY(0)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "fade-in-up": {
          from: { opacity: "0", transform: "translateY(6px)" },
          // Com fill-mode "backwards" (abaixo) nada do keyframe fica aplicado depois da
          // entrada: um transform residual, mesmo neutro, prende descendentes
          // `position: fixed` (botão flutuante, formulários) dentro do elemento.
          to: { opacity: "1", transform: "none" },
        },
        "dialog-in": {
          from: { opacity: "0", transform: "translateY(12px) scale(0.98)" },
          to: { opacity: "1", transform: "none" },
        },
      },
      animation: {
        "cadeado-abre": "cadeado-abre 800ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards",
        estouro: "estouro 900ms cubic-bezier(0.34, 1.56, 0.64, 1)",
        "pulso-cliente": "pulso-cliente 1.8s ease-out infinite",
        "modal-pop": "modal-pop 480ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards",
        shimmer: "shimmer 2.8s linear infinite",
        "fade-in": "fade-in 350ms ease-out both",
        "fade-in-up": "fade-in-up 500ms ease-out backwards",
        "dialog-in": "dialog-in 420ms cubic-bezier(0.16, 1, 0.3, 1) backwards",
      },
    },
  },
  plugins: [],
};

export default config;
