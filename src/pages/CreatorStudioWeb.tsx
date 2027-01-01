import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Sticker } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';

type Props = { user: any; onOpenAuth: () => void; onBack: () => void };

type StickerPack = {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  cover_url?: string | null;
  is_premium?: boolean | null;
  stickers?: Array<{ id: string; name: string; image_url: string; format?: string | null }>;
};

export const CreatorStudioWeb: React.FC<Props> = ({ user, onOpenAuth, onBack }) => {
  const [packs, setPacks] = useState<StickerPack[]>([]);
  const [installed, setInstalled] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyPack, setBusyPack] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError('');
      const { data, error: queryError } = await supabase
        .from('sticker_packs')
        .select('id,name,description,category,cover_url,is_premium,stickers(id,name,image_url,format)')
        .eq('is_published', true)
        .order('sort_order')
        .order('created_at', { ascending: false })
        .limit(30);

      if (!alive) return;
      if (queryError) {
        setError('Não foi possível carregar os stickers. Tenta novamente.');
      } else {
        setPacks((data || []) as StickerPack[]);
      }

      if (user?.id) {
        const { data: owned, error: ownedError } = await supabase
          .from('user_sticker_packs')
          .select('pack_id')
          .eq('user_id', user.id);
        if (!alive) return;
        if (!ownedError) setInstalled((owned || []).map((item: any) => item.pack_id));
      }
      if (alive) setLoading(false);
    };
    void load();
    return () => { alive = false; };
  }, [user?.id]);

  const installPack = async (packId: string) => {
    if (!user?.id) { onOpenAuth(); return; }
    setBusyPack(packId);
    setError('');
    const { error: saveError } = await supabase
      .from('user_sticker_packs')
      .upsert({ user_id: user.id, pack_id: packId }, { onConflict: 'user_id,pack_id' });
    if (saveError) {
      setError('Não foi possível adicionar esta coleção. Tenta novamente.');
    } else {
      setInstalled(current => current.includes(packId) ? current : [...current, packId]);
    }
    setBusyPack(null);
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-3 py-4 pb-24 sm:px-6">
      <div className="mb-5 flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Voltar" className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700">
          <ArrowLeft size={19} />
        </button>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-[#0A66F0]">KONECTA</p>
          <h1 className="text-xl font-extrabold text-slate-900">Stickers</h1>
        </div>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}
      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">A carregar stickers…</div>
      ) : packs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center">
          <Sticker size={32} className="mx-auto mb-3 text-[#0A66F0]" />
          <p className="font-semibold text-slate-800">Ainda não há coleções publicadas.</p>
          <p className="mt-1 text-sm text-slate-500">As novas coleções aparecerão aqui.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {packs.map(pack => {
            const isInstalled = installed.includes(pack.id);
            return (
              <article key={pack.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex items-center gap-3 p-3">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-50">
                    {pack.cover_url ? <img src={pack.cover_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <Sticker className="text-[#0A66F0]" size={25} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-bold text-slate-900">{pack.name}</h2>
                    <p className="text-xs text-slate-500">{pack.category || 'KONECTA'} · {pack.stickers?.length || 0} stickers</p>
                    {pack.description && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{pack.description}</p>}
                  </div>
                </div>
                {!!pack.stickers?.length && (
                  <div className="flex gap-2 overflow-x-auto px-3 pb-3">
                    {pack.stickers.slice(0, 6).map(sticker => (
                      <img key={sticker.id} src={sticker.image_url} alt={sticker.name} title={sticker.name} loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-lg bg-slate-50 object-contain" />
                    ))}
                  </div>
                )}
                <div className="border-t border-slate-100 px-3 py-2.5">
                  <button type="button" disabled={isInstalled || busyPack === pack.id} onClick={() => void installPack(pack.id)} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0A66F0] px-4 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:bg-slate-100 disabled:text-slate-500">
                    {isInstalled ? <><Check size={16} /> Adicionado</> : busyPack === pack.id ? 'A adicionar…' : 'Adicionar coleção'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
};
