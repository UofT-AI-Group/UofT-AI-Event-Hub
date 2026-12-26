"use client";

import { useEffect, useId, useRef, useState } from "react";
import { logout } from "@/app/ops/actions";
import { useTheme } from "./ThemeProvider";
import { ThemeIcon } from "./ThemeToggle";

export default function TopbarMenu() {
    const [open, setOpen] = useState(false);
    const menuId = useId();
    const containerRef = useRef<HTMLDivElement>(null);
    const toggleRef = useRef<HTMLButtonElement>(null);
    const { theme, toggleTheme } = useTheme();
    const light = theme === "light";
    const themeLabel = light ? "Dark mode" : "Light mode";

    useEffect(() => {
        if (!open) return;

        function handlePointerDown(event: PointerEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setOpen(false);
                toggleRef.current?.focus();
            }
        }

        const mediaQuery = window.matchMedia("(min-width: 400px)");
        function handleResize(event: MediaQueryListEvent) {
            if (event.matches) setOpen(false);
        }

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        mediaQuery.addEventListener("change", handleResize);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
            mediaQuery.removeEventListener("change", handleResize);
        };
    }, [open]);

    return (
        <div className="topbar-menu" ref={containerRef}>
            <button
                ref={toggleRef}
                type="button"
                className="button button-quiet topbar-menu-toggle"
                aria-expanded={open}
                aria-controls={menuId}
                aria-label={open ? "Close menu" : "Open menu"}
                onClick={() => setOpen((current) => !current)}
            >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    {open ? (
                        <path d="M6 6 18 18M18 6 6 18" strokeLinecap="round" />
                    ) : (
                        <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
                    )}
                </svg>
            </button>

            {open && (
                <div id={menuId} className="panel topbar-menu-panel">
                    <button
                        type="button"
                        className="button button-quiet topbar-menu-item"
                        onClick={toggleTheme}
                    >
                        <ThemeIcon light={light} />
                        <span>{themeLabel}</span>
                    </button>
                    <form action={logout}>
                        <button className="button button-quiet topbar-menu-item" type="submit">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                                <path d="M15 4h4v16h-4M10 17l5-5-5-5M15 12H4" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            <span>Sign out</span>
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}
