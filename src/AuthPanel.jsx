import { useEffect, useState } from "react";

function AuthPanel({ supabase, user, forceOpen, onDismiss }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    try {
      const result =
        mode === "sign-up"
          ? await supabase.auth.signUp({ email, password })
          : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;

      if (mode === "sign-up" && !result.data.session) {
        setMessage("Účet je vytvořen. Dokončete registraci podle e-mailu.");
      } else {
        setMessage("Přihlášení proběhlo úspěšně.");
      }
      setPassword("");
    } catch (error) {
      setMessage(`Přihlášení se nezdařilo: ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setMessage("Byli jste odhlášeni.");
    } catch (error) {
      setMessage(`Odhlášení se nezdařilo: ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  if (!supabase) {
    return (
      <div className="auth-panel auth-panel-inactive">
        <strong>Synchronizace přečtených položek</strong>
        <small>
          Vyžaduje nastavení Supabase. Veřejné ukázkové prohlížení zůstává dostupné.
        </small>
      </div>
    );
  }

  if (user) {
    return (
      <div className={`auth-panel ${open ? "is-open" : ""}`}>
        <div className="auth-panel-heading">
          <strong>{user.email}</strong>
          <small>Stav přečtení se načítá z účtu i na dalších zařízeních po obnovení stránky.</small>
        </div>
        <button className="auth-secondary-button" type="button" onClick={signOut} disabled={busy}>
          Odhlásit se
        </button>
        {open && (
          <button
            className="auth-close-button"
            type="button"
            onClick={() => {
              setOpen(false);
              onDismiss?.();
            }}
          >
            Zavřít
          </button>
        )}
        {message && <p className="auth-message" role="status">{message}</p>}
      </div>
    );
  }

  return (
    <div className={`auth-panel ${open ? "is-open" : ""}`}>
      {!open ? (
        <button
          className="auth-open-button"
          type="button"
          onClick={() => {
            setOpen(true);
            setMessage("");
          }}
        >
          Přihlásit se pro synchronizaci přečtených
        </button>
      ) : (
        <>
          <div className="auth-panel-heading">
            <strong>{mode === "sign-in" ? "Přihlášení" : "Vytvořit účet"}</strong>
            <small>Veřejné prohlížení nevyžaduje účet.</small>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <label>
              E-mail
              <input
                autoComplete="email"
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label>
              Heslo
              <input
                autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                required
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button className="auth-submit-button" type="submit" disabled={busy}>
              {busy ? "Čekejte…" : mode === "sign-in" ? "Přihlásit se" : "Vytvořit účet"}
            </button>
          </form>
          <div className="auth-form-actions">
            <button
              type="button"
              onClick={() => {
                setMode(mode === "sign-in" ? "sign-up" : "sign-in");
                setMessage("");
              }}
            >
              {mode === "sign-in" ? "Vytvořit nový účet" : "Už mám účet"}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setMessage("");
                onDismiss?.();
              }}
            >
              Zavřít
            </button>
          </div>
          {message && <p className="auth-message" role="status">{message}</p>}
        </>
      )}
    </div>
  );
}

export default AuthPanel;
