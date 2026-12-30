import { useEffect, useState } from "react";
import { Check, ShieldCheck, UserCheck, UserX, Users } from "lucide-react";
import { supabase } from "./lib/supabase";

type Profile = {
  user_id: string; email: string; first_name: string; last_name: string;
  role: "user"|"analyst"|"admin"; account_status: "pending"|"active"|"rejected"|"blocked";
  registered_at: string; last_sign_in_at: string|null; identity_verified_at: string|null;
};
type Audit = { id: string; target_user_id: string|null; actor_id: string|null; action: string; created_at:string };
const statusLabels = {pending:"Čeká na schválení",active:"Aktivní",rejected:"Zamítnutý",blocked:"Zablokovaný"};
const roleLabels = {user:"Běžný uživatel",analyst:"Analytik",admin:"Administrátor"};

export function UserManagement({ onChanged }: { onChanged: () => void }) {
  const [profiles,setProfiles]=useState<Profile[]>([]);
  const [audit,setAudit]=useState<Audit[]>([]);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState("");
  const [query,setQuery]=useState("");
  const [statusFilter,setStatusFilter]=useState("all");
  const [approving,setApproving]=useState<Profile|null>(null);
  const [code,setCode]=useState("");
  const [identityConfirmed,setIdentityConfirmed]=useState(false);
  const [showAudit,setShowAudit]=useState(false);

  const load=async()=> {
    if(!supabase)return;
    const [p,a]=await Promise.all([
      supabase.from("market_radar_profiles").select("*").order("registered_at",{ascending:false}),
      supabase.from("market_radar_admin_actions").select("id,target_user_id,actor_id,action,created_at").order("created_at",{ascending:false}).limit(100),
    ]);
    if(p.error||a.error)setError(p.error?.message ?? a.error?.message ?? "");
    else {setProfiles((p.data??[]) as Profile[]);setAudit((a.data??[]) as Audit[]);}
  };
  useEffect(()=>{void load();},[]);

  const action=async(target:string,status?:string,role?:string)=> {
    if(!supabase)return;
    setBusy(target);setError("");setNotice("");
    const {error}=await supabase.rpc("admin_set_user_account",{target_user_id:target,new_status:status??null,new_role:role??null});
    if(error)setError(error.message);else{setNotice("Změna účtu byla uložená.");await load();onChanged();}
    setBusy("");
  };

  const approve=async()=> {
    if(!supabase||!approving||!identityConfirmed)return;
    setBusy(approving.user_id);setError("");setNotice("");
    const {data,error}=await supabase.rpc("admin_approve_market_radar_account",{
      target_user_id:approving.user_id,supplied_code:code.trim(),identity_confirmed:identityConfirmed,
    });
    if(error)setError(error.message);
    else if(data){setNotice("Identita ověřena a účet schválen.");setApproving(null);setCode("");setIdentityConfirmed(false);await load();onChanged();}
    else setError("Kód je neplatný, vypršel nebo byl vyčerpán limit pokusů. Požádejte uživatele o nový kód.");
    setBusy("");
  };

  const counts={
    pending:profiles.filter(p=>p.account_status==="pending").length,
    active:profiles.filter(p=>p.account_status==="active").length,
    rejected:profiles.filter(p=>p.account_status==="rejected").length,
    blocked:profiles.filter(p=>p.account_status==="blocked").length,
  };
  const visible=profiles.filter(p=>(statusFilter==="all"||p.account_status===statusFilter)&&
    (p.first_name+" "+p.last_name+" "+p.email).toLowerCase().includes(query.toLowerCase()));
  const nameOf=(id:string|null)=>profiles.find(p=>p.user_id===id)?.email ?? "—";

  return <div className="page-enter">
    <div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot"/>SPRÁVA PŘÍSTUPU</div><h1>Správa uživatelů</h1></div><button className="btn-secondary" onClick={()=>void load()}>Obnovit seznam</button></div>
    <div className="stats-grid user-stat-grid">
      <div className="stat-card"><div className="stat-card-top"><span>Čekající žádosti</span><Users size={17}/></div><div className="stat-value">{counts.pending}</div></div>
      <div className="stat-card"><div className="stat-card-top"><span>Aktivní uživatelé</span><UserCheck size={17}/></div><div className="stat-value">{counts.active}</div></div>
      <div className="stat-card"><div className="stat-card-top"><span>Zamítnuté žádosti</span><UserX size={17}/></div><div className="stat-value">{counts.rejected}</div></div>
      <div className="stat-card"><div className="stat-card-top"><span>Zablokovaní</span><ShieldCheck size={17}/></div><div className="stat-value">{counts.blocked}</div></div>
    </div>
    {error&&<div className="demo-banner" role="alert">{error}</div>}
    {notice&&<div className="candidate-notice"><Check size={15}/>{notice}</div>}
    {approving&&<section className="panel candidate-review" aria-label="Ověření identity">
      <h2>Ověření: {approving.email}</h2><p>Vyzvěte kolegu přes jeho známý firemní účet v Teams nebo osobně, aby vám předal kód z vlastní přihlášené registrace. Nestačí shoda jména nebo adresy.</p>
      <label className="form-field"><span>Jednorázový kód</span><input value={code} autoComplete="off" onChange={e=>setCode(e.target.value)}/></label>
      <label className="form-field"><span><input type="checkbox" checked={identityConfirmed} onChange={e=>setIdentityConfirmed(e.target.checked)}/> Nezávisle jsem ověřil identitu a vlastnictví této registrace.</span></label>
      <div className="user-actions"><button className="btn-primary" disabled={!!busy||!identityConfirmed||!code.trim()} onClick={()=>void approve()}>Ověřit a schválit</button><button className="btn-secondary" onClick={()=>{setApproving(null);setCode("");setIdentityConfirmed(false);}}>Zrušit</button></div>
    </section>}
    <div className="panel user-table-wrap">
      <div className="candidate-filter"><label>Hledat<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Jméno nebo e-mail"/></label><label>Stav<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">Všechny</option>{Object.entries(statusLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>
      <table className="user-table"><thead><tr><th>Uživatel</th><th>Registrace</th><th>Poslední přihlášení</th><th>Role</th><th>Stav</th><th>Akce</th></tr></thead><tbody>
      {visible.map(profile=> <tr key={profile.user_id}><td><b>{profile.first_name||"—"} {profile.last_name||""}</b><small>{profile.email}</small></td><td>{new Date(profile.registered_at).toLocaleDateString("cs-CZ")}</td><td>{profile.last_sign_in_at?new Date(profile.last_sign_in_at).toLocaleString("cs-CZ"):"Nikdy"}</td><td><select value={profile.role} disabled={!!busy||profile.account_status!=="active"} onChange={event=>void action(profile.user_id,undefined,event.target.value)}>{Object.entries(roleLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></td><td><span className={`candidate-state candidate-state-${profile.account_status}`}>{statusLabels[profile.account_status]}</span></td><td><div className="user-actions">
      {profile.account_status==="pending"&&<><button disabled={!!busy} onClick={()=>{setApproving(profile);setCode("");setIdentityConfirmed(false);}}><Check size={13}/>Ověřit a schválit</button><button disabled={!!busy} onClick={()=>void action(profile.user_id,"rejected")}><UserX size={13}/>Zamítnout</button></>}
      {profile.account_status==="active"&&<button disabled={!!busy} onClick={()=>void action(profile.user_id,"blocked")}>Zablokovat</button>}
      {profile.account_status==="blocked"&&<button disabled={!!busy} onClick={()=>void action(profile.user_id,profile.identity_verified_at?"active":"pending")}>{profile.identity_verified_at?"Obnovit přístup":"Vrátit k ověření"}</button>}
      {profile.account_status==="rejected"&&<button disabled={!!busy} onClick={()=>void action(profile.user_id,"pending")}>Vrátit k ověření</button>}
      </div></td></tr>)}
      </tbody></table>
      {!visible.length&&<p className="candidate-empty">Žádné odpovídající žádosti.</p>}
    </div>
    <section className="panel candidate-review"><button className="btn-secondary" onClick={()=>setShowAudit(!showAudit)}>{showAudit?"Skrýt":"Zobrazit"} historii schválení a změn</button>{showAudit&&<div className="user-table-wrap"><table className="user-table"><thead><tr><th>Datum</th><th>Akce</th><th>Uživatel</th><th>Administrátor</th></tr></thead><tbody>{audit.map(a=><tr key={a.id}><td>{new Date(a.created_at).toLocaleString("cs-CZ")}</td><td>{a.action==="identity_verified_and_approved"?"Ověření a schválení":"Změna stavu nebo role"}</td><td>{nameOf(a.target_user_id)}</td><td>{nameOf(a.actor_id)}</td></tr>)}</tbody></table></div>}</section>
  </div>;
}
