import React, { useEffect, useRef, useState } from 'react';
import { Camera, Coins, FileText, Sticker, Video, ImagePlus, RefreshCw, Upload, X, ShieldCheck, PhoneCall } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { uploadMedia } from '../lib/cloudinary';

type Props = { user: any; onOpenAuth: () => void; onBack: () => void };

export const CreatorStudioWeb: React.FC<Props> = ({ user, onOpenAuth, onBack }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [mediaUrl, setMediaUrl] = useState('');
  const [stickers, setStickers] = useState<any[]>([]);
  const [wallet, setWallet] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [pdfUrl, setPdfUrl] = useState('');
  const [error, setError] = useState('');
  const [active, setActive] = useState<'camera'|'stickers'|'coins'|'pdf'|'calls'>('camera');

  useEffect(() => {
    if (!user?.id) { setLoading(false); return; }
    let alive = true;
    (async () => {
      setLoading(true); setError('');
      const [packs, balance] = await Promise.all([
        supabase.from('sticker_packs').select('id,name,description,category,cover_url,is_premium,stickers(id,name,image_url,format)').eq('is_published', true).order('sort_order').order('created_at', { ascending: false }),
        supabase.from('konecta_coin_wallets').select('balance,total_earned').eq('user_id', user.id).maybeSingle()
      ]);
      if (!alive) return;
      if (packs.error) setError('Não foi possível carregar os stickers: ' + packs.error.message);
      else setStickers(packs.data || []);
      if (balance.error && !/does not exist|schema cache/i.test(balance.error.message)) setError(prev => prev || 'Não foi possível carregar a carteira: ' + balance.error.message);
      setWallet(balance.data || { balance: 0, total_earned: 0 });
      setLoading(false);
    })();
    return () => { alive = false; streamRef.current?.getTracks().forEach(t => t.stop()); };
  }, [user?.id]);

  const openCamera = async () => {
    if (!user) { onOpenAuth(); return; }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => { if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play(); } });
    } catch (e: any) { setError(e?.message || 'Autoriza a câmara e o microfone para continuar.'); }
  };
  const closeCamera = () => { streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null; setCameraOpen(false); setRecording(false); };
  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream || !window.MediaRecorder) { setError('Este navegador não suporta gravação de vídeo.'); return; }
    chunksRef.current = [];
    const mime = ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    recorder.ondataavailable = e => { if (e.data.size) chunksRef.current.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
      setMediaFile(new File([blob], 'konecta-estudio.webm', { type: blob.type }));
      closeCamera();
    };
    recorderRef.current = recorder; recorder.start(); setRecording(true);
  };
  const stopRecording = () => { if (recorderRef.current?.state === 'recording') recorderRef.current.stop(); };
  const uploadCaptured = async () => {
    if (!mediaFile) return;
    setUploading(true); setUploadPct(0); setError('');
    try {
      const result = await uploadMedia(mediaFile, setUploadPct, { kind: mediaFile.type.startsWith('video/') ? 'studio_clip' : 'post', userId: user?.id });
      setMediaUrl(result.secure_url);
    } catch (e: any) { setError(e?.message || 'Falha ao enviar o ficheiro.'); }
    finally { setUploading(false); }
  };
  const installPack = async (packId: string) => {
    if (!user) { onOpenAuth(); return; }
    const { error: e } = await supabase.from('user_sticker_packs').upsert({ user_id: user.id, pack_id: packId }, { onConflict: 'user_id,pack_id' });
    if (e) setError(e.message); else setError('Coleção adicionada à tua conta.');
  };

  const tabs = [
    { id:'camera', label:'Câmara', icon:Camera }, { id:'stickers', label:'Stickers', icon:Sticker },
    { id:'coins', label:'Coins', icon:Coins }, { id:'pdf', label:'PDF', icon:FileText }, { id:'calls', label:'Chamadas', icon:PhoneCall }
  ] as const;

  return <main className="mx-auto w-full max-w-5xl px-3 sm:px-6 py-5 pb-24">
    <div className="mb-5 flex items-center gap-3">
      <button onClick={onBack} className="rounded-full bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700" aria-label="Voltar">← Voltar</button>
      <div><p className="text-xs font-bold uppercase tracking-widest text-blue-600">KONECTA</p><h1 className="text-2xl font-black text-slate-900">Estúdio e ferramentas</h1></div>
    </div>
    <nav className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Ferramentas">
      {tabs.map(t => { const Icon=t.icon; return <button key={t.id} onClick={()=>setActive(t.id)} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-bold ${active===t.id?'bg-[#0A66F0] text-white':'text-slate-600 hover:bg-blue-50'}`}><Icon size={19}/>{t.label}</button>; })}
    </nav>
    {error && <div role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error}<button onClick={()=>setError('')} className="float-right" aria-label="Fechar aviso"><X size={16}/></button></div>}
    {active==='camera' && <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="mb-4 flex items-center gap-2"><Camera className="text-blue-600"/><h2 className="text-lg font-extrabold">Câmara e gravação</h2></div>
      {cameraOpen ? <div className="space-y-3"><video ref={videoRef} autoPlay muted playsInline className="aspect-video w-full rounded-2xl bg-black object-cover"/><div className="flex flex-wrap gap-2"><button onClick={recording?stopRecording:startRecording} className={`rounded-xl px-4 py-3 font-bold text-white ${recording?'bg-red-600':'bg-[#0A66F0]'}`}>{recording?'Parar gravação':'Iniciar gravação'}</button><button onClick={closeCamera} className="rounded-xl bg-slate-100 px-4 py-3 font-bold">Fechar câmara</button></div></div> : <div className="rounded-2xl bg-slate-50 p-6 text-center"><Camera size={36} className="mx-auto mb-3 text-blue-600"/><p className="font-bold text-slate-800">Grava vídeos diretamente no navegador</p><p className="mt-1 text-sm text-slate-500">A câmara requer HTTPS e autorização do dispositivo.</p><button onClick={openCamera} className="mt-4 rounded-xl bg-[#0A66F0] px-5 py-3 font-bold text-white">Abrir câmara</button></div>}
      <div className="mt-4 flex flex-wrap items-center gap-3"><label className="cursor-pointer rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold"><ImagePlus size={17} className="mr-2 inline"/>Escolher ficheiro<input className="hidden" type="file" accept="image/*,video/*" onChange={e=>setMediaFile(e.target.files?.[0]||null)}/></label>{mediaFile&&<span className="text-sm text-slate-600">{mediaFile.name}</span>}<button disabled={!mediaFile||uploading} onClick={uploadCaptured} className="rounded-xl bg-[#0A66F0] px-4 py-3 text-sm font-bold text-white disabled:opacity-40">{uploading?`A enviar ${uploadPct}%`:'Enviar para Cloudinary'}</button></div>
      {mediaUrl&&<p className="mt-3 break-all rounded-xl bg-blue-50 p-3 text-xs text-blue-800">Ficheiro enviado: {mediaUrl}</p>}
    </section>}
    {active==='stickers' && <section className="mt-5"><h2 className="mb-3 text-lg font-extrabold">Loja de stickers</h2>{loading?<p className="p-6 text-slate-500">A carregar coleções…</p>:stickers.length===0?<p className="rounded-2xl bg-white p-6 text-slate-500">Ainda não existem coleções publicadas.</p>:<div className="grid gap-3 sm:grid-cols-2">{stickers.map(pack=><article key={pack.id} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex gap-3"><div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-50">{pack.cover_url?<img src={pack.cover_url} alt="" className="h-full w-full object-cover"/>:<Sticker className="text-blue-600"/>}</div><div className="min-w-0 flex-1"><h3 className="font-bold">{pack.name}</h3><p className="text-xs text-slate-500">{pack.category||'KONECTA'} · {pack.stickers?.length||0} stickers</p><p className="mt-1 text-sm text-slate-600">{pack.description}</p></div></div><div className="mt-3 flex flex-wrap gap-2">{(pack.stickers||[]).slice(0,8).map((s:any)=><img key={s.id} src={s.image_url} alt={s.name} title={s.name} className="h-11 w-11 rounded-lg object-contain bg-slate-50"/> )}</div><button onClick={()=>installPack(pack.id)} className="mt-3 w-full rounded-xl bg-[#0A66F0] py-2.5 text-sm font-bold text-white">Adicionar coleção</button></article>)}</div>}</section>}
    {active==='coins' && <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-6"><div className="flex items-center gap-2"><Coins className="text-amber-500"/><h2 className="text-lg font-extrabold">KONECTA Coins</h2></div>{!user?<p className="mt-3 text-sm text-slate-600">Inicia sessão para consultar a tua carteira.</p>:loading?<p className="mt-3 text-sm text-slate-500">A carregar carteira…</p>:<div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-blue-50 p-4"><p className="text-xs font-bold text-blue-700">Saldo disponível</p><p className="mt-1 text-3xl font-black text-blue-900">{wallet?.balance??0}</p></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold text-slate-500">Total ganho</p><p className="mt-1 text-3xl font-black text-slate-900">{wallet?.total_earned??0}</p></div></div>}<p className="mt-4 text-xs text-slate-500">A carteira é lida do servidor. A atribuição de moedas continua protegida pela validação do servidor; não simulamos recompensas de anúncios na web.</p></section>}
    {active==='pdf' && <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-4 sm:p-6"><div className="flex items-center gap-2"><FileText className="text-blue-600"/><h2 className="text-lg font-extrabold">Leitor de documentos PDF</h2></div><label className="mt-4 block text-sm font-semibold">Endereço público do PDF<input value={pdfUrl} onChange={e=>setPdfUrl(e.target.value)} placeholder="https://…" className="mt-2 w-full rounded-xl border border-slate-300 p-3 outline-none focus:border-blue-500"/></label>{pdfUrl.startsWith('https://')&&<iframe title="Leitor PDF KONECTA" src={pdfUrl} className="mt-4 h-[70vh] w-full rounded-xl border border-slate-200"/>}</section>}
    {active==='calls' && <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-6"><div className="flex items-center gap-2"><PhoneCall className="text-blue-600"/><h2 className="text-lg font-extrabold">Chamadas de voz e vídeo</h2></div><p className="mt-3 text-sm leading-6 text-slate-600">A implementação Android usa o SDK nativo LiveKit. Para ativar chamadas nesta versão web é necessário ligar o cliente LiveKit para navegador ao emissor seguro de tokens já existente. Não vamos apresentar uma chamada falsa nem alterar o serviço de chamadas do APK.</p><div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><ShieldCheck className="mr-2 inline" size={17}/>Integração web LiveKit ainda pendente de validação.</div></section>}
  </main>;
};
