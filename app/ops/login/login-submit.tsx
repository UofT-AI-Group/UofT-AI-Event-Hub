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
                    <div className="showPassword">
                        <input
                            id="showPassword"
                            type="checkbox"
                            className="button button-quiet password-toggle"
                            checked={showPassword}
                            aria-controls="password"
                            onChange={(event) => setShowPassword(event.target.checked)}
                        />
                        <label htmlFor="showPassword">
                            {showPassword ? "Hide Password" : "Show Password"}
                        </label>
                    </div>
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
