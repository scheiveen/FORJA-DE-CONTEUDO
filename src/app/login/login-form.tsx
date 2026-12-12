"use client";

import { useActionState, useState } from "react";
import { btnGhost, btnPrimary, inputCls, labelCls } from "@/components/ui";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, null);
  const [withPassword, setWithPassword] = useState(false);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className={labelCls}>
          E-mail
        </label>
        <input id="email" name="email" type="email" autoComplete="email" required className={inputCls} placeholder="voce@empresa.com" />
      </div>
      {withPassword && (
        <div>
          <label htmlFor="password" className={labelCls}>
            Senha
          </label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className={inputCls} />
        </div>
      )}
      <button type="submit" className={`${btnPrimary} w-full`} disabled={pending}>
        {pending ? "Enviando…" : withPassword ? "Entrar" : "Receber link de acesso"}
      </button>
      <button type="button" className={`${btnGhost} w-full`} onClick={() => setWithPassword((v) => !v)}>
        {withPassword ? "Usar link por e-mail" : "Entrar com senha"}
      </button>
      {state?.error && <p className="text-sm text-red-300">{state.error}</p>}
      {state?.sent && <p className="text-sm text-emerald-300">{state.sent}</p>}
    </form>
  );
}
