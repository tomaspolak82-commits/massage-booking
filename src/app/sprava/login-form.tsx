"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { type LoginState, loginAction } from "../actions";

const initial: LoginState = { status: "idle" };

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initial);
  const t = texts.admin;

  return (
    <form action={action} aria-labelledby="login-heading">
      <h2 id="login-heading">{t.loginHeading}</h2>
      {state.status === "error" && <p role="alert">{texts.errors[state.code]}</p>}
      <p>
        <label htmlFor="password">{t.password}</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={256} />
      </p>
      <button type="submit" disabled={pending}>
        {t.login}
      </button>
    </form>
  );
}
