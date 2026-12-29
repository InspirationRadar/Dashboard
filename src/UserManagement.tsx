import { useEffect, useState } from "react";
import { Check, KeyRound, ShieldCheck, UserCheck, UserX, Users } from "lucide-react";
import { supabase } from "./lib/supabase";

type Profile = {
  user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: "user"|"analyst"|"admin";
  account_status: "pending"|"active"|"rejected"|"blocked";
  registered_at: string;
  last_sign_in_at: string|null;
};

export function UserManagement() {
  const [profiles,setProfiles]=useState<Profile[]>([]);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState("");

  const load=async()=> {
    if(!supabase)return;
    const {data,error}=await supabase.from("market_radar_profiles").select("*").order("registered_at",{ascending:false});
    if(error)setError(error.message);else setProfiles((data??[]) as Profile[]);
  };
  useEffect(()=>{void load();},[]);

  const action=async(target:string,status?:string,role?:string)=> {
    if(!supabase)return;
    setBusy(target);setError("");
    const {error}=await supabase.rpc("admin_set_user_account",{target_user_id:target,new_status:status??null,new_role:role??null});
    if(error)setError(error.message);else{setNotice("Změna účtu byla uložená.");await load();}
    setBusy("");
  };

  const createCode=async(target:string)=> {
    if(!supabase)return;
    setBusy(target);setError("");
    const {data,error}=await supabase.rpc("admin_create_verification_code",{target_user_id:target});
    if(error)setError(error.message);
    else setNotice(`Jednorázový ověřovací kód: ${data}. Potvrďte osobu a vlastnictví účtu nezávisle.`);
    setBusy("");
  };

  const consumeCode=async(profile:Profile)=> {
    if(!supabase)return;
    const code=window.prompt(`Zadejte jednorázový kód pro ${profile.email}. Ověření identity proběhlo nezávisle přes Teams nebo osobně.`);
    if(!code)return;
    setBusy(profile.user_id);
    const {data,error}=await supabase.rpc("admin_consume_verification_code",{target_user_id:profile.user_id,supplied_code:code});
    if(error)setError(error.message);
    else if(data)setNotice("Jednorázový kód byl ověřen. Nyní můžete účet schválit.");
    else setError("Kód je neplatný nebo jeho platnost skončila.");
    setBusy("");
  };

  const counts={
    pending:profiles.filter(p=>p.account_status==="pending").length,
    active:profiles.filter(p=>p.account_status==="active").length,
    rejected:profiles.filter(p=>p.account_status==="rejected").length,
    blocked:profiles.filter(p=>p.account_status==="blocked").length,
  };

  return <div className="page-enter">
    <div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-dot"/>SPRÁVA PŘÍSTUPU</div><h1>Správa uživatelů</h1></div></div>
    <div className="stats-grid user-stat-grid">
      <div className="stat-card"><div className="stat-card-top"><span>Čekající žádosti</span><Users size={17}/></div><div className="stat-value">{counts.pending}</div></div>
      <div className="stat-card"><div className="stat-card-top"><span>Aktivní uživatelé</span><UserCheck size={17}/></div><div className="stat-value">{counts.active}</div></div>
      <div className="stat-card"><div className="stat-card-top"><span>Zamítnuté žádosti</span><UserX size={17}/></div><div className="stat-value">{counts.rejected}</div></div>
      <div className="stat-card"><div className="stat-card-top"><span>Zablokovaní</span><ShieldCheck size={17}/></div><div className="stat-value">{counts.blocked}</div></div>
    </div>
    {error&&<div className="demo-banner">{error}</div>}
    {notice&&<div className="candidate-notice"><Check size={15}/>{notice}</div>}
    <div className="panel user-table-wrap"><table className="user-table"><thead><tr><th>Uživatel</th><th>Registrace</th><th>Poslední přihlášení</th><th>Role</th><th>Stav</th><th>Akce</th></tr></thead><tbody>
      {profiles.map(profile=> <tr key={profile.user_id}><td><b>{profile.first_name||"—"} {profile.last_name||""}</b><small>{profile.email}</small></td><td>{new Date(profile.registered_at).toLocaleDateString("cs-CZ")}</td><td>{profile.last_sign_in_at?new Date(profile.last_sign_in_at).toLocaleString("cs-CZ"):"Nikdy"}</td><td><select value={profile.role} disabled={busy===profile.user_id} onChange={event=>void action(profile.user_id,undefined,event.target.value)}><option value="user">Běžný uživatel</option><option value="analyst">Analytik</option><option value="admin">Administrátor</option></select></td><td><span className={`candidate-state candidate-state-${profile.account_status}`}>{profile.account_status}</span></td><td><div className="user-actions">{profile.account_status==="pending"&&<><button onClick={()=>void createCode(profile.user_id)}><KeyRound size={13}/>Kód</button><button onClick={()=>void consumeCode(profile)}>Ověřit</button><button onClick={()=>void action(profile.user_id,"active")}><Check size={13}/>Schválit</button><button onClick={()=>void action(profile.user_id,"rejected")}><UserX size={13}/>Zamítnout</button></>}<button onClick={()=>void action(profile.user_id,profile.account_status==="blocked"?"active":"blocked")}>{profile.account_status==="blocked"?"Obnovit":"Zablokovat"}</button></div></td></tr>)}
    </tbody></table></div>
  </div>;
}
