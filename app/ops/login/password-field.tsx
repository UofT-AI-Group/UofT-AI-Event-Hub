"use client";

import { useState } from "react";

export function PasswordField() {
  const [showPassword, setShowPassword] = useState(false);

  return (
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
          aria-pressed={showPassword}
          aria-controls="password"
          onClick={() => setShowPassword((prev) => !prev)}
        />
        <label htmlFor="showPassword">
          {showPassword ? "Hide Password" : "Show Password"}
        </label>
      </div>
    </div>
  );
}

