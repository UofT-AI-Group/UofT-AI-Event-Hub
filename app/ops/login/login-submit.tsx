"use client";

import { useActionState, useState } from "react";
import { login, type LoginState } from "@/app/ops/actions";

type LoginSubmitProps = {
    initialError?: string;
    configured: boolean;
};

export function LoginSubmit({ initialError, configured }: LoginSubmitProps) {
    const [showPassword, setShowPassword] = useState(false);
    const initialState: LoginState = {
        error: initialError === "password" ? "Incorrect password. Please try again." : "",
    };
    const [state, formAction, isPending] = useActionState(login, initialState);

    return (
        <>
            {state.error && (
                <p className="login-error" role="alert" aria-live="polite">
                    {state.error}
                </p>
            )}
            <form className="login-form" action={formAction}>
                <label htmlFor="password">Shared ops password</label>
                <div className="password-field">
                    <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        maxLength={1024}
                    />
                    <button
                        type="button"
                        className="button button-quiet password-toggle"
                        aria-pressed={showPassword}
                        aria-controls="password"
                        onClick={() => setShowPassword((shown) => !shown)}
                    >
                        {showPassword ? "Hide Password" : "Show Password"}
                    </button>
                </div>
                <button
                    className="button button-primary"
                    type="submit"
                    disabled={!configured || isPending}
                >
                    {isPending ? "Signing in..." : "Sign in"}
                </button>
            </form>
        </>
    );
}
