import React,{useCallback,useEffect,useState} from 'react';
import {CheckCircle2,RefreshCw,XCircle,ShieldCheck} from 'lucide-react';
import {supabase} from '../../../lib/supabaseClient';

type RequestRow={id:string;user_id:string;agent_id:string;request_note?:string|null;requested_at:string;profile?:{username?:string;display_name?:string}|null;admin_note?:string|null};
type AgentRow={id:string;agent_key:string;name:string};
export const KonectaAIPremiumAccessPanel:React.FC=()=>{
 const [requests,setRequests]=useState<RequestRow[]>([]),[agents,setAgents]=useState<AgentRow[]>([]);
 const [busy,setBusy]=useState<string|null>(null),[message,setMessage]=useState(''),[error,setError]=useState('');
 const [days,setDays]=useState(30);
 const refresh=useCallback(async()=>{
  setError('');
  const [{data:agentData,error:agentError},{data,error:fnError}]=await Promise.all([
   supabase.from('konecta_ai_agents').select('id,agent_key,name'),
   supabase.functions.invoke('konecta-admin-ops',{body:{action:'premium_requests'}})
  ]);
  if(agentError){setError('Não foi possível carregar os agentes.');return;}
  if(fnError||!data?.ok){setError(data?.error||fnError?.message||'Não foi possível carregar pedidos Premium.');return;}
  setAgents(agentData||[]);setRequests(data.requests||[]);
 },[]);
 useEffect(()=>{void refresh();},[refresh]);
 const decide=async(row:RequestRow,decision:'approved'|'rejected')=>{
  setBusy(row.id);setError('');setMessage('');
  const {data,error:invokeError}=await supabase.functions.invoke('konecta-admin-ops',{body:{action:'review_premium_request',request_id:row.id,decision,valid_days:days,admin_note:decision==='approved'?`Acesso Premium activado manualmente por ${days} dias.`:'Pedido rejeitado pelo administrador.'}});
  if(invokeError||!data?.ok)setError(data?.error||invokeError?.message||'Não foi possível actualizar o pedido.');
  else {setMessage(decision==='approved'?'Acesso Premium activado.':'Pedido rejeitado.');await refresh();}
  setBusy(null);
 };
 const agentName=(id:string)=>agents.find(a=>a.id===id)?.name||'Agente KONECTA';
 return <section className="mt-6 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="flex items-center gap-2 text-lg font-black text-slate-900"><ShieldCheck size={19} className="text-blue-700"/> Activação manual Premium</h3><p className="mt-1 text-sm text-slate-500">Aprova ou rejeita pedidos. Plano: 5.000 Kz por mês. A activação é feita manualmente após confirmação, sem API de pagamentos.</p></div><button onClick={()=>void refresh()} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700"><RefreshCw size={15}/> Actualizar</button></div>
  <label className="mb-4 block max-w-xs text-xs font-bold text-slate-600">Validade do acesso após confirmação do pagamento<select value={days} onChange={e=>setDays(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-sm"><option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option><option value={180}>180 dias</option><option value={365}>365 dias</option></select></label>
  {message&&<p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}{error&&<p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  {!requests.length?<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Não existem pedidos Premium pendentes.</p>:<div className="space-y-3">{requests.map(row=><article key={row.id} className="rounded-xl border border-slate-200 p-4">
   <div className="flex flex-wrap items-start justify-between gap-3"><div><h4 className="font-bold text-slate-900">{agentName(row.agent_id)}</h4><p className="mt-1 text-xs text-slate-500">Utilizador: {row.profile?.display_name||row.profile?.username||row.user_id.slice(0,8)} · Pedido: {new Date(row.requested_at).toLocaleString('pt-AO')}</p><p className="mt-2 text-sm text-slate-600">{row.request_note||'Pedido de acesso Premium.'}</p></div><div className="flex gap-2"><button disabled={!!busy} onClick={()=>void decide(row,'approved')} className="flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy===row.id?'A guardar…':<><CheckCircle2 size={14}/> Aprovar</>}</button><button disabled={!!busy} onClick={()=>void decide(row,'rejected')} className="flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50"><XCircle size={14}/> Rejeitar</button></div></div>
  </article>)}</div>}
 </section>;
};
