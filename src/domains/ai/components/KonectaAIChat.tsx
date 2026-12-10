import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Menu, Send, Paperclip, Plus, MessageSquare, X, Copy, FileText } from 'lucide-react';
import { supabase } from '../../../lib/supabaseClient';

type Agent = { id: string; agent_key: string; name: string; purpose?: string; status: string };
type Message = { id: string; role: 'user' | 'assistant'; content: string; created_at?: string; attachmentName?: string; attachmentPreview?: string; attachments?: Array<{name:string;mime:string;path?:string}> };
type ChatAttachment = { name:string; mime:string; dataUrl?:string; text?:string; preview?:string; file?:File };
type Conversation = { id:string; title:string; last_message_at?:string };

const endpoint = 'https://rrczdshxyuamtomuswmv.supabase.co/functions/v1/konecta-ai-chat';
const KONECTA_AI_LOGO_URL = '/konecta-ai-logo.webp';

function Logo({small=false}:{small?:boolean}) {
  return <img src={KONECTA_AI_LOGO_URL} alt="KONECTA" className={`${small?'h-10 w-10':'h-12 w-12'} shrink-0 rounded-full border border-slate-100 bg-white object-contain`} />;
}
function MessageText({text}:{text:string}) {
  const renderInline=(value:string,keyPrefix:string)=>value.split(/(https?:\/\/[^\s)]+|\[[^\]]+\]\(https?:\/\/[^)]+\)|`[^`]+`|\*\*[^*]+\*\*)/g).map((part,k)=>{
    const key=keyPrefix+'-'+k;
    const md=part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if(md)return <a key={key} href={md[2]} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 break-all">{md[1]}</a>;
    if(/^https?:\/\//.test(part))return <a key={key} href={part} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 break-all">{part}</a>;
    if(part.startsWith('**')&&part.endsWith('**'))return <strong key={key}>{part.slice(2,-2)}</strong>;
    if(part.startsWith('`')&&part.endsWith('`'))return <code key={key} className="rounded bg-slate-100 px-1">{part.slice(1,-1)}</code>;
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
  const blocks=text.split(/\n{2,}/);
  return <div className="space-y-2 text-[15px] leading-6 break-words">
    {blocks.map((block,i)=>{
      const lines=block.split('\n');
      return <div key={i}>{lines.map((line,j)=>{
        const isBullet=/^\s*[-*•]\s+/.test(line);
        const clean=line.replace(/^\s*[-*•]\s+/,'');
        return <div key={j} className={isBullet?'flex gap-2':''}>{isBullet&&<span className="text-[#111827]">•</span>}<span>{renderInline(clean,`${i}-${j}`)}</span></div>;
      })}</div>;
    })}
  </div>;
}

export const KonectaAIChat: React.FC<{user:any; onBack?:()=>void; embedded?:boolean}> = ({user,onBack,embedded=false}) => {
  const [agents,setAgents]=useState<Agent[]>([]);
  const agentKey='core';
  const [attachment,setAttachment]=useState<ChatAttachment|null>(null);
  const [lightbox,setLightbox]=useState<string|null>(null);
  const fileInputRef=useRef<HTMLInputElement>(null);
  const [messages,setMessages]=useState<Message[]>([]);
  const [conversations,setConversations]=useState<Conversation[]>([]);
  const [conversationId,setConversationId]=useState<string|null>(null);
  const [input,setInput]=useState('');
  const [busy,setBusy]=useState(false);
  const [drawer,setDrawer]=useState(false);
  const [error,setError]=useState('');
  const [loadingAgents,setLoadingAgents]=useState(true);
  const [billing,setBilling]=useState<any>(null);
  const [notices,setNotices]=useState<any[]>([]);
  const [paused,setPaused]=useState(false);
  const [pauseReason,setPauseReason]=useState('');
  const bottomRef=useRef<HTMLDivElement>(null);
  const abortRef=useRef<AbortController|null>(null);

  const loadConversations=useCallback(async()=>{
    if(!user?.id)return;
    const {data}=await supabase.from('konecta_ai_chat_conversations').select('id,title,last_message_at').eq('user_id',user.id).order('last_message_at',{ascending:false}).limit(15);
    setConversations(data||[]);
  },[user?.id]);

  const loadAgents=useCallback(async()=>{
    if(paused){setLoadingAgents(false);return;}
    setLoadingAgents(true);setError('');
    const {data,error:agentError}=await supabase.functions.invoke('konecta-ai-chat',{body:{action:'list_agents'}});
    if(agentError||!data?.ok){setError(data?.error||agentError?.message||'Não foi possível carregar os agentes.');setLoadingAgents(false);return;}
    const active:Agent[]=(data.agents||[]).filter((a:Agent)=>a.agent_key==='core');
    setAgents(active);
    setLoadingAgents(false);
  },[user?.id,paused]);

  const loadAIStatus=useCallback(async()=>{
    const {data,error:statusError}=await supabase.functions.invoke('konecta-ai-chat',{body:{action:'get_ai_status'}});
    if(statusError||!data?.ok)return;
    setBilling(data.billing||null);setNotices(data.notices||[]);
    const noticeIds=(data.notices||[]).map((n:any)=>n.id).filter(Boolean);if(noticeIds.length)void supabase.from('konecta_ai_user_notices').update({read_at:new Date().toISOString()}).in('id',noticeIds);
    const isPaused=data.control?.status==='paused';setPaused(isPaused);setPauseReason(data.control?.reason||data.control?.admin_message||'');
  },[]);

  useEffect(()=>{
    void loadAIStatus().then(()=>loadAgents());void loadConversations();
    const refreshAccess=()=>{if(document.visibilityState==='visible')void loadAgents();};
    const timer=window.setInterval(refreshAccess,15000);
    window.addEventListener('focus',refreshAccess);
    document.addEventListener('visibilitychange',refreshAccess);
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',refreshAccess);document.removeEventListener('visibilitychange',refreshAccess);abortRef.current?.abort();};
  },[loadAgents,loadConversations,loadAIStatus]);
  useEffect(()=>{bottomRef.current?.scrollIntoView({behavior:'smooth'});},[messages,busy]);

  const send=async()=>{
    const prompt=input.trim();if((!prompt&&!attachment)||busy||paused)return;
    setInput('');setError('');setBusy(true);
    const outgoingAttachment=attachment;setAttachment(null);
    const storedPrompt=[prompt,outgoingAttachment?.text?`\n\n[Documento anexado: ${outgoingAttachment.name}]\n${outgoingAttachment.text}`:'',outgoingAttachment?.dataUrl?`\n\n[Imagem anexada: ${outgoingAttachment.name}]`:'' ].join('').trim();
    const userMessage:Message={id:crypto.randomUUID(),role:'user',content:storedPrompt||prompt||`Analisa este ficheiro: ${outgoingAttachment?.name||'anexo'}`,attachmentName:outgoingAttachment?.name,attachmentPreview:outgoingAttachment?.preview};
    const assistantMessage:Message={id:crypto.randomUUID(),role:'assistant',content:''};
    setMessages(prev=>[...prev,userMessage,assistantMessage]);
    const updateAssistant=(content:string|((current:string)=>string))=>setMessages(prev=>prev.map(m=>m.id===assistantMessage.id?{...m,content:typeof content==='function'?content(m.content):content}:m));
    try{
      const {data:sessionData}=await supabase.auth.getSession();
      const token=sessionData.session?.access_token;if(!token)throw new Error('A sessão expirou. Inicia sessão novamente.');
      let savedAttachment:any=null;
      if(outgoingAttachment?.file){
        const safeName=outgoingAttachment.file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100);
        const path=`${user.id}/${conversationId||'new'}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
        const {error:uploadError}=await supabase.storage.from('konecta-ai-attachments').upload(path,outgoingAttachment.file,{contentType:outgoingAttachment.mime,upsert:false});
        if(uploadError)throw new Error('Não foi possível guardar o anexo. Tenta novamente.');
        savedAttachment={name:outgoingAttachment.name,mime:outgoingAttachment.mime,path};
      }
      const controller=new AbortController();abortRef.current=controller;
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`,'apikey':(import.meta as any).env?.VITE_SUPABASE_ANON_KEY||''},body:JSON.stringify({message:storedPrompt||prompt,conversation_id:conversationId,agent_key:'core',image:null,attachment:savedAttachment}),signal:controller.signal});
      if(!response.ok||!response.body){
        const data=await response.json().catch(()=>({}));
        if(data.paused){setPaused(true);setPauseReason(data.reason||data.message||'Actividade temporariamente pausada.');throw new Error('A tua actividade na KONECTA AI foi pausada pelo administrador.');}
        if(data.premium_required){setError(data.error||'Este agente requer Premium.');setDrawer(true);throw new Error(data.error||'Acesso Premium necessário.');}
        throw new Error(data.error||'Não foi possível contactar a KONECTA AI.');
      }
      const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
      while(true){
        const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});
        const chunks=buffer.split(/\n\n/);buffer=chunks.pop()||'';
        for(const chunk of chunks){
          const event=chunk.match(/^event:\s*(.+)$/m)?.[1]?.trim();const dataLine=chunk.match(/^data:\s*(.+)$/m)?.[1];
          if(!dataLine)continue;let data:any;try{data=JSON.parse(dataLine)}catch{continue;}
          if(event==='start'&&data.conversation_id)setConversationId(data.conversation_id);
          if(event==='billing')setBilling(data);
          if(event==='billing_reminder')setNotices(prev=>[{id:'billing-'+Date.now(),notice_type:'billing_reminder',title:'Contribuição mensal KONECTA AI',message:data.message,created_at:new Date().toISOString()},...prev]);
          if(event==='delta'&&typeof data.text==='string')updateAssistant((current)=>current+data.text);
          if(event==='done')void loadConversations();
          if(event==='error')throw new Error(data.error||'A resposta foi interrompida.');
        }
      }
    }catch(e:any){
      if(e?.name!=='AbortError'){setError(e?.message||'Ocorreu um erro.');updateAssistant('Não consegui concluir esta resposta. Tenta novamente.');}
    }finally{setBusy(false);abortRef.current=null;}
  };

  const openConversation=async(id:string)=>{
    const {data,error:loadError}=await supabase.from('konecta_ai_chat_messages').select('id,role,content,created_at,attachments').eq('conversation_id',id).eq('user_id',user.id).order('created_at',{ascending:true}).limit(100);
    if(loadError){setError('Não foi possível abrir esta conversa.');return;}
    const restored=await Promise.all((data||[]).map(async(row:any)=>{
      const files=Array.isArray(row.attachments)?row.attachments:[];
      const first=files[0];let preview:string|undefined;
      if(first?.path){const {data:signed,error:signedError}=await supabase.storage.from('konecta-ai-attachments').createSignedUrl(first.path,3600);if(!signedError)preview=signed?.signedUrl;}
      return {...row,attachmentName:first?.name,attachmentPreview:preview,attachments:files};
    }));
    setConversationId(id);setMessages(restored as Message[]);setError('');setDrawer(false);
  };
  const newChat=()=>{setMessages([]);setConversationId(null);setError('');setDrawer(false);};
    return <div className="fixed inset-0 z-[121] flex h-[100dvh] min-h-0 w-screen flex-col overflow-hidden bg-white text-[#111827]">
    <header className="relative z-30 flex h-14 shrink-0 items-center border-b border-slate-100 bg-white px-3 pt-[env(safe-area-inset-top)]">
      <button onClick={onBack||(()=>window.history.back())} aria-label="Voltar" className="flex h-11 w-11 items-center justify-center text-[#111827]">
        <ArrowLeft size={27}/>
      </button>
      <Logo small/>
      <div className="ml-2 min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-[#111827]">KONECTA AI</p>
        <p className="text-[11px] text-slate-500">Assistente inteligente</p>
      </div>
      <button onClick={()=>setDrawer(true)} aria-label="Ver agentes e conversas" className="flex h-11 w-11 items-center justify-center rounded-full text-[#111827] hover:bg-slate-50">
        <Menu size={23}/>
      </button>
    </header>
    {lightbox&&<div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/90 p-3" onClick={()=>setLightbox(null)}><button className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white" aria-label="Fechar imagem"><X size={24}/></button><img src={lightbox} alt="Imagem ampliada" className="max-h-[90dvh] max-w-full object-contain"/></div>}
    {drawer&&<div className="absolute inset-0 z-40 bg-slate-950/25" onClick={()=>setDrawer(false)}>
      <aside className="absolute right-0 top-0 h-full w-[min(88vw,360px)] overflow-y-auto bg-white p-5 shadow-2xl" onClick={e=>e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-extrabold">KONECTA AI</h2><button onClick={()=>setDrawer(false)} className="text-sm text-blue-700">Fechar</button></div>
        <button onClick={newChat} className="mb-4 flex w-full items-center gap-2 rounded-xl bg-[#0756D8] px-4 py-3 font-bold text-white"><Plus size={17}/> Nova conversa</button>
        <div className="mb-2 rounded-xl border border-blue-100 bg-blue-50/40 p-3"><div className="flex items-center gap-3"><Logo small/><div><p className="font-bold text-slate-900">KONECTA AI</p><p className="text-xs text-slate-500">Assistente único da plataforma</p></div></div></div>
        <div className="mt-6 border-t border-slate-100 pt-4"><h3 className="mb-2 text-sm font-extrabold">Conversas recentes</h3>{conversations.length?conversations.map(c=><button key={c.id} onClick={()=>void openConversation(c.id)} className="mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><MessageSquare size={15} className="shrink-0 text-blue-600"/><span className="truncate">{c.title||'Nova conversa'}</span></button>):<p className="text-xs text-slate-400">Ainda não existem conversas guardadas.</p>}</div>
        <p className="mt-4 text-xs leading-5 text-slate-500">Um único assistente para conversar, escrever, compreender imagens e ajudar a utilizar a KONECTA.</p>
      </aside>
    </div>}
    <main className="flex min-h-0 w-full flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-5 pt-4">
      {paused&&<div role="alert" className="mx-auto mb-4 w-full max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p className="font-bold">Actividade KONECTA AI temporariamente pausada</p><p className="mt-1">{pauseReason||'Contacta o apoio KONECTA para mais informações.'}</p></div>}
      {notices.map(n=><div key={n.id} className={`mx-auto mb-3 w-full max-w-xl rounded-xl border p-3 text-sm ${n.notice_type==='billing_reminder'?'border-amber-200 bg-amber-50 text-amber-900':'border-slate-200 bg-slate-50 text-slate-800'}`}><p className="font-bold">{n.title}</p><p className="mt-1">{n.message}</p>{n.reason&&<p className="mt-1">Motivo: {n.reason}</p>}</div>)}
      {!messages.length&&!paused&&<div className="mt-12 flex flex-col items-center text-center"><Logo/><h2 className="mt-4 text-xl font-bold">Olá! Sou a KONECTA AI.</h2><p className="mt-2 max-w-md text-slate-600">Como posso ajudar-te hoje? Pergunta, pede ajuda para escrever, estudar, analisar um texto ou explorar as funcionalidades da KONECTA.</p><button onClick={()=>setInput('Quero saber mais sobre a KONECTA.')} className="mt-6 rounded-full bg-[#0756D8] px-5 py-3 text-sm font-semibold text-white">Quero saber mais sobre a KONECTA</button></div>}
      <div className="space-y-5">{messages.map(m=><div key={m.id} className={`flex items-end gap-2 ${m.role==='user'?'justify-end':'justify-start'}`}>
        <div className={`min-w-0 max-w-[92%] break-words [overflow-wrap:anywhere] ${m.role==='user'&&!m.attachmentPreview?'rounded-2xl rounded-br-md bg-[#0756D8] px-4 py-3 text-white':m.role==='user'&&m.attachmentPreview?'w-full max-w-[92%] bg-white px-1 py-1 text-[#111827]':'w-full px-1 py-1 text-[#111827]'}`}>
          {m.attachmentPreview&&<button onClick={()=>setLightbox(m.attachmentPreview||null)} className="mb-2 block max-w-full"><img src={m.attachmentPreview} alt={m.attachmentName||'Imagem anexada'} className="max-h-56 max-w-full rounded-xl object-contain"/></button>}
          {m.attachmentName&&!m.attachmentPreview&&<p className="mb-2 flex items-center gap-2 text-xs"><FileText size={14}/>{m.attachmentName}</p>}
          {m.content?<MessageText text={m.content}/>:busy?<span className="inline-flex items-center gap-2 text-sm text-slate-500"><span className="h-2 w-2 animate-pulse rounded-full bg-blue-600"/>A escrever…</span>:null}
          {m.role==='assistant'&&busy&&m.content&&<span className="ml-1 inline-block h-4 w-1 animate-pulse bg-[#111827] align-middle"/>}
        </div>
        {m.role==='assistant'&&m.content&&!busy&&<button onClick={()=>void navigator.clipboard?.writeText(m.content)} title="Copiar resposta" aria-label="Copiar resposta" className="mb-1 shrink-0 rounded-full p-2 text-slate-500 hover:bg-slate-100"><Copy size={15}/></button>}
      </div>)}</div>
      <div ref={bottomRef}/>
      {error&&<p role="alert" className="mx-auto mt-3 max-w-xl rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </main>
    <footer className="relative z-20 w-full shrink-0 border-t border-slate-100 bg-white px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2">
      <div className="mb-2 h-7 overflow-hidden border-y border-slate-100 bg-white text-[11px] font-semibold text-[#0B1B46]" aria-label="Informação sobre contribuição mensal"><style>{'@keyframes konectaAiTicker{0%{transform:translateX(-100%)}100%{transform:translateX(100vw)}}'}</style><div className="h-full w-max whitespace-nowrap flex items-center" style={{animation:'konectaAiTicker 20s linear infinite'}}>KONECTA AI · Taxa inicial: 500 Kz · Contribuição mensal: 2.000 Kz · Express: +244 976 848 444 · O teu período mensal começa na primeira conversa. &nbsp;&nbsp;&nbsp; KONECTA AI · Taxa inicial: 500 Kz · Mensal: 2.000 Kz · Express: +244 976 848 444&nbsp;&nbsp;&nbsp;</div></div>
      {attachment&&<div className="mb-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700">{attachment.preview?<button onClick={()=>setLightbox(attachment.preview||null)}><img src={attachment.preview} className="h-10 w-10 rounded object-cover"/></button>:<FileText size={18}/>}<span className="min-w-0 flex-1 truncate">{attachment.name}</span><button onClick={()=>setAttachment(null)} aria-label="Remover anexo"><X size={16}/></button></div>}
      <div className="flex w-full items-end gap-2">
        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,.txt,.md,.csv,.json,.log" className="hidden" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>4.5*1024*1024){setError('O ficheiro deve ter no máximo 4,5 MB.');e.target.value='';return;}try{if(f.type.startsWith('image/')){const dataUrl=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=reject;r.readAsDataURL(f);});setAttachment({name:f.name,mime:f.type,dataUrl,preview:dataUrl,file:f});}else if(/text\/|json|csv/.test(f.type)||/\.(txt|md|csv|json|log)$/i.test(f.name)){const text=await f.text();if(text.length>8000)throw new Error('O documento excede o limite de 8.000 caracteres por mensagem.');setAttachment({name:f.name,mime:f.type,text,file:f});}else{throw new Error('Formato não suportado nesta versão. Para análise visual, anexa uma imagem JPG, PNG ou WEBP.');}}catch(err:any){setError(err.message||'Não foi possível ler o ficheiro.');}e.target.value='';}}/>
        <button onClick={()=>fileInputRef.current?.click()} aria-label="Anexar imagem ou documento" title="Anexar imagem ou documento" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[#0B1B46]"><Paperclip size={22}/></button>
        <textarea value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void send();}}} rows={1} placeholder={paused?'Chat temporariamente pausado':'Escrever mensagem...'} disabled={paused} className="max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-3xl border border-slate-200 bg-white px-5 py-3 text-[16px] text-[#111827] outline-none placeholder:text-slate-500 focus:border-slate-400"/>
        <button onClick={()=>void send()} disabled={busy||paused||(!input.trim()&&!attachment)} aria-label="Enviar mensagem" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#0756D8] text-white disabled:opacity-50"><Send size={25} fill="white"/></button>
      </div>
      <p className="mt-1 text-center text-[10px] text-slate-400">{billing?.initial_fee_status==='paid'?'Taxa inicial de 500 Kz confirmada': 'Taxa inicial: 500 Kz por Express'} · {billing?.next_due_at?`Mensalidade de 2.000 Kz até ${new Date(billing.next_due_at).toLocaleDateString('pt-AO')}`:'A contagem mensal começa na primeira conversa'} · Express +244 976 848 444 · Imagens até 4,5 MB · documentos de texto até 8.000 caracteres</p>
    </footer>
  </div>;
};
