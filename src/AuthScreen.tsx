import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LockKeyhole, Radar, UserPlus } from "lucide-react";
import { supabase } from "./lib/supabase";
import { tipsportEmailFromLocal } from "./lib/security";

export function AuthScreen({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [emailLocal, setEmailLocal] = useState("");
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setError("");
    setBusy(true);
    if (mode === "register") {
      const email = tipsportEmailFromLocal(emailLocal);
      if (!email) {
        setError("Zadejte pouze první část firemního e-mailu před znakem @.");
        setBusy(false);
        return;
      }
      if (password.length < 8 || password !== passwordAgain) {
        setError("Heslo musí mít alespoň 8 znaků a hesla se musí shodovat.");
        setBusy(false);
        return;
      }
      const result = await supabase.auth.signUp({
        email,
        password,
        options: { data: { first_name: firstName.trim(), last_name: lastName.trim() } },
      });
      if (result.error) setError(result.error.message);
      else setRegistered(true);
    } else {
      const result = await supabase.auth.signInWithPassword({ email: `${emailLocal.trim()}@tipsport.cz`, password });
      if (result.error) setError(result.error.message);
      else onAuthenticated();
    }
    setBusy(false);
  };

  if (registered) return (
    <main className="auth-page">
      <section className="auth-shell panel">
        <div className="auth-brand"><Radar size={24} /><b>Market Radar</b></div>
        <h1>Registrace přijata</h1>
        <p>Vaše registrace byla přijata. Přístup do Market Radaru získáte po schválení administrátorem.</p>
        <button className="btn-primary" onClick={() => { setRegistered(false); setMode("login"); }}>Zpět na přihlášení</button>
      </section>
    </main>
  );

  return (
    <main className="auth-page">
      <section className="auth-shell panel">
        <div className="auth-brand"><Radar size={24} /><b>Market Radar</b><span>Tipsport Product Intelligence</span></div>
        <h1>{mode === "login" ? "Přihlášení" : "Registrace účtu"}</h1>
        <form onSubmit={(event) => void submit(event)} className="auth-form">
          {mode === "register" && <>
            <label className="form-field"><span>Jméno</span><input required value={firstName} onChange={(event) => setFirstName(event.target.value)} /></label>
            <label className="form-field"><span>Příjmení</span><input required value={lastName} onChange={(event) => setLastName(event.target.value)} /></label>
          </>}
          <label className="form-field"><span>Firemní e-mail</span><div className="email-suffix"><input aria-label="První část firemního e-mailu" required value={emailLocal} onChange={(event) => setEmailLocal(event.target.value)} /><b>@tipsport.cz</b></div></label>
          <label className="form-field"><span>Heslo</span><div className="password-field"><input required type={showPassword ? "text" : "password"} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Skrýt heslo" : "Zobrazit heslo"}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
          {mode === "register" && <label className="form-field"><span>Potvrzení hesla</span><input required type="password" minLength={8} value={passwordAgain} onChange={(event) => setPasswordAgain(event.target.value)} /></label>}
          {error && <p className="error-text">{error}</p>}
          <button className="btn-primary" disabled={busy}>{busy ? "Zpracovávám…" : mode === "login" ? "Přihlásit" : "Zaregistrovat"}</button>
        </form>
        <button className="auth-switch" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
          {mode === "login" ? <><UserPlus size={14} /> Vytvořit účet</> : <><LockKeyhole size={14} /> Už mám účet</>}
        </button>
      </section>
    </main>
  );
}

export function PendingAccount({ status, onRefresh }: { status:"pending"|"blocked"|"rejected"; onRefresh:()=>void }) {
  const [code,setCode]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const generate=async()=>{
    if(!supabase)return;
    setBusy(true);setError("");setCode("");
    const {data,error}=await supabase.rpc("request_market_radar_verification_code");
    if(error)setError(error.message);else setCode(String(data));
    setBusy(false);
  };
  return <main className="auth-page"><section className="auth-shell panel">
    <div className="auth-brand"><Radar size={24}/><b>Market Radar</b></div>
    <h1>{status==="pending"?"Čeká na schválení":"Přístup omezen"}</h1>
    <p>{status==="pending"?"Vaše registrace byla přijata. Vygenerujte jednorázový kód a předejte jej administrátorovi přes svůj známý firemní účet v Teams nebo osobně.":status==="blocked"?"Přístup k účtu byl zablokován. Obraťte se na správce.":"Registrace byla zamítnuta."}</p>
    {status==="pending"&&<><button className="btn-primary" disabled={busy} onClick={()=>void generate()}>Vygenerovat ověřovací kód</button>
    {code&&<div className="form-field"><label htmlFor="verification-code">Jednorázový kód (platnost 15 minut)</label><input id="verification-code" readOnly value={code} onFocus={e=>e.target.select()}/><button className="btn-secondary" onClick={()=>void navigator.clipboard.writeText(code).catch(()=>setError("Kód zkopírujte ručně."))}>Zkopírovat kód</button></div>}</>}
    {error&&<p role="alert" className="error-text">{error}</p>}
    <button className="btn-secondary" onClick={onRefresh}>Zkontrolovat stav</button>
    <button className="btn-secondary" onClick={()=>void supabase?.auth.signOut()}>Odhlásit</button>
  </section></main>;
}
