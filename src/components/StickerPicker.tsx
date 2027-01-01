import React, { useState } from 'react';
import { Sticker, X } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';

type StickerItem = { id: string; name: string; image_url: string };

type Props = {
  onSelect: (url: string, name: string) => void;
  className?: string;
  title?: string;
  iconSize?: number;
};

export const StickerPicker: React.FC<Props> = ({
  onSelect,
  className = '',
  title = 'Enviar sticker',
  iconSize = 19
}) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<StickerItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');

  const showPicker = async () => {
    setOpen(true);
    if (loaded || loading) return;
    setLoading(true);
    setError('');
    try {
      const { data, error: queryError } = await supabase
        .from('sticker_packs')
        .select('stickers(id,name,image_url)')
        .eq('is_published', true)
        .limit(30);
      if (queryError) throw queryError;
      setItems((data || []).flatMap((pack: any) => pack.stickers || []).filter((item: any) => item.image_url).slice(0, 100));
      setLoaded(true);
    } catch (e) {
      console.error('Erro ao carregar stickers:', e);
      setError('Não foi possível carregar os stickers. Tenta novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => void showPicker()} className={className} title={title} aria-label={title}>
        <Sticker size={iconSize} />
      </button>
      {open && (
        <div className="fixed inset-0 z-[260] flex items-end justify-center bg-black/45 p-2 sm:items-center" role="dialog" aria-modal="true" aria-label="Escolher sticker" onClick={() => setOpen(false)}>
          <section className="max-h-[72dvh] w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl" onClick={event => event.stopPropagation()}>
            <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-2 font-bold text-slate-900"><Sticker size={18} className="text-[#0A66F0]" /> Stickers</div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-full p-2 text-slate-500 hover:bg-slate-100" aria-label="Fechar"><X size={18} /></button>
            </header>
            {loading ? <p className="p-8 text-center text-sm text-slate-500">A carregar stickers…</p> :
              error ? <div className="p-6 text-center"><p className="text-sm text-rose-600">{error}</p><button type="button" onClick={() => { setLoaded(false); void showPicker(); }} className="mt-3 text-sm font-bold text-[#0A66F0]">Tentar novamente</button></div> :
              items.length ? <div className="grid max-h-[58dvh] grid-cols-5 gap-2 overflow-y-auto p-3 sm:grid-cols-6">
                {items.map(item => <button key={item.id} type="button" onClick={() => { onSelect(item.image_url, item.name); setOpen(false); }} title={item.name} aria-label={`Enviar sticker ${item.name}`} className="flex aspect-square items-center justify-center rounded-xl bg-slate-50 p-2 transition hover:bg-blue-50 active:scale-95"><img src={item.image_url} alt={item.name} loading="lazy" decoding="async" className="h-full w-full object-contain" /></button>)}
              </div> : <p className="p-8 text-center text-sm text-slate-500">Ainda não há stickers publicados.</p>}
          </section>
        </div>
      )}
    </>
  );
};
