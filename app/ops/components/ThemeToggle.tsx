"use client";

import { useTheme } from "./ThemeProvider";

export function ThemeIcon({ light }: { light: boolean }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            {light ? (
                <path d="M20.5 13.1A8.5 8.5 0 0 1 10.9 3.5a8.5 8.5 0 1 0 9.6 9.6Z" strokeLinejoin="round" />
            ) : (
                <>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
                </>
            )}
        </svg>
    );
}

export default function ThemeToggle() {
    const { theme, toggleTheme } = useTheme();
    const light = theme === "light";
    const label = light ? "Dark mode" : "Light mode";

    return (
        <button type="button" className="button button-quiet theme-toggle" onClick={toggleTheme} aria-label={label} title={label}>
            <ThemeIcon light={light} />
        </button>
    );
}
