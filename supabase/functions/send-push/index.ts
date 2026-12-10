// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "https://esm.sh/web-push@3.6.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-secret, x-konecta-worker-secret",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!serviceRoleKey) return new Response(JSON.stringify({ error: "Configuração do servidor incompleta." }), { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const supabaseClient = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceRoleKey);
    const authHeader = req.headers.get("Authorization") ?? "";
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const xPushSecret = req.headers.get("x-push-secret") ?? "";
    const xWorkerSecret = req.headers.get("x-konecta-worker-secret") ?? "";
    const configuredPushSecret = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";
    const isServiceRole = bearerToken.length > 0 && bearerToken === serviceRoleKey;
    const isPushSecret = configuredPushSecret.length > 0 && xPushSecret === configuredPushSecret;

    const { data: workerSetting, error: workerSettingError } = await supabaseClient
      .from("konecta_ai_settings").select("setting_value")
      .eq("setting_key", "worker_secret").maybeSingle();
    const expectedWorkerSecret = workerSetting?.setting_value?.value;
    const isWorkerSecret = !workerSettingError && typeof expectedWorkerSecret === "string"
      && xWorkerSecret.length > 0 && xWorkerSecret.length === expectedWorkerSecret.length
      && [...xWorkerSecret].every((ch, i) => ch.charCodeAt(0) === expectedWorkerSecret.charCodeAt(i));

    if (!isServiceRole && !isPushSecret && !isWorkerSecret) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { user_id, title, body, icon, url, notification_type, target_id, notification_id } = await req.json();
    if (!user_id || !title) return new Response(JSON.stringify({ error: "Parâmetros obrigatórios em falta." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { data: devices, error } = await supabaseClient.from("push_devices").select("*").eq("user_id", user_id).eq("enabled", true);
    if (error) throw error;
    if (!devices?.length) return new Response(JSON.stringify({ success: true, count: 0, attempted: 0, message: "Sem dispositivos associados." }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
    const vapidSubject = Deno.env.get("VAPID_SUBJECT") || "mailto:suporte@konectaangola.online";
    if (!vapidPublicKey || !vapidPrivateKey) return new Response(JSON.stringify({ success: false, message: "Notificações push não configuradas." }), { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    const isIncomingCall = notification_type === "incoming_call";
    const officialLogo = icon || "https://pub-1254e1eb3a2d4f5c862358bd53521486.r2.dev/Emails/file_0000000048e081f4b8e6153888da12ba.png";
    const payload = JSON.stringify({
      id: notification_id || target_id || undefined,
      title,
      body: body || "",
      icon: officialLogo,
      badge: officialLogo,
      url: url || (isIncomingCall ? "/messages" : "/notifications"),
      notification_type: notification_type || "push",
      target_id: target_id || null,
      tag: isIncomingCall ? `konecta-call-${target_id || notification_id || user_id}` : (notification_id || undefined),
      requireInteraction: isIncomingCall,
      silent: false
    });

    const sendResults = await Promise.allSettled(devices.map(async (device) => {
      let subscription;
      try { subscription = typeof device.device_token === "string" ? JSON.parse(device.device_token) : device.device_token; }
      catch { return { id: device.id, status: "invalid_json" }; }
      try {
        await webpush.sendNotification(subscription, payload);
        return { id: device.id, status: "sent" };
      } catch (err) {
        if (err?.statusCode === 410 || err?.statusCode === 404) await supabaseClient.from("push_devices").delete().eq("id", device.id);
        throw err;
      }
    }));
    const sent = sendResults.filter(x => x.status === "fulfilled").length;
    return new Response(JSON.stringify({
      success: sent > 0,
      count: sent,
      attempted: sendResults.length,
      results: sendResults.map(x => x.status === "fulfilled" ? x.value : { status: "failed", reason: String(x.reason?.message || x.reason || "Erro push") })
    }), { status: sent > 0 ? 200 : 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || "Erro interno no servidor push" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});