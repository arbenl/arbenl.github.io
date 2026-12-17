"use client";

import { useState } from "react";

export function Reopen({id}:{id:string}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  async function start(){
    if(!window.confirm("Të hapet një kod i ri për 2 minuta për këtë orë? Konfirmimet e mëparshme ruhen."))return;
    setBusy(true);
    setError(false);
    try{
      const response=await fetch("/api/class-sessions/"+id+"/state",{
        method:"PATCH",headers:{"content-type":"application/json"},
        body:JSON.stringify({state:"open",reopen:true,reason:"Afat shtesë për konfirmimet e munguara, me ruajtjen e regjistrit."})
      });
      if(!response.ok)throw new Error();
      window.location.assign("/staff/project/"+id);
    }catch{setBusy(false);setError(true)}
  }
  return <div className="reopen"><button type="button" disabled={busy} onClick={start}>{busy?"Duke hapur…":"Rihap praninë për 2 minuta"}</button>
    <span>Pranitë ekzistuese ruhen. Vetëm studentët që mungojnë në listë duhet ta shkruajnë kodin e ri.</span>
    {error && <p role="alert">Nuk u hap kodi. Rifresko listën dhe provo përsëri.</p>}</div>
}

export function PrintList() {
  return <button className="admin-link" onClick={() => window.print()}>Printo listën / PDF</button>;
}
