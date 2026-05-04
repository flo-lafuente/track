// ════════════════════════════════════════════════════════════
//  Edge Function — admin-create-user
// ════════════════════════════════════════════════════════════
//  Permet à l'admin de Track de créer un nouveau compte
//  utilisateur sans déconnecter sa propre session, en utilisant
//  la service_role key côté serveur (jamais exposée).
//
//  Déployée dans Supabase Dashboard → Edge Functions →
//  Create new function → name: admin-create-user
// ════════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // 1. Vérifier que l'appelant est authentifié
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return json({ error: 'Missing Authorization header' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // 2. Client "user" avec le JWT de l'appelant (pour vérifier son rôle)
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user) {
      return json({ error: 'Not authenticated' }, 401);
    }

    // 3. Vérifier que l'appelant est admin
    const { data: profile, error: profErr } = await userClient
      .from('profiles').select('role').eq('id', user.id).single();
    if (profErr || profile?.role !== 'admin') {
      return json({ error: 'Admin only' }, 403);
    }

    // 4. Récupérer + valider le body
    const { username, display_name, password } = await req.json();
    if (!username || !display_name || !password) {
      return json({ error: 'Missing fields (username, display_name, password)' }, 400);
    }
    if (password.length < 8) {
      return json({ error: 'Password too short (min 8 chars)' }, 400);
    }
    if (!/^[a-z0-9_]{2,30}$/.test(username)) {
      return json({ error: 'Invalid username format (a-z 0-9 _ only, 2-30 chars)' }, 400);
    }

    // 5. Client admin (service role) pour créer l'utilisateur
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    // 6. Vérifier que le username n'est pas déjà pris
    const { data: existing } = await adminClient
      .from('profiles').select('id').eq('username', username).maybeSingle();
    if (existing) {
      return json({ error: 'Username already taken' }, 409);
    }

    // 7. Créer le compte auth (email = ${username}@track.app, interne)
    const email = `${username}@track.app`;
    const { data: newUser, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // skip email confirmation
    });
    if (createErr || !newUser?.user) {
      return json({ error: createErr?.message || 'Auth create failed' }, 500);
    }

    // 8. Créer la ligne profile (trigger crée auto la ligne goals par défaut)
    const { error: profileErr } = await adminClient.from('profiles').insert({
      id: newUser.user.id,
      username,
      display_name,
      role: 'user',
    });

    if (profileErr) {
      // Rollback: supprimer le user auth créé
      await adminClient.auth.admin.deleteUser(newUser.user.id);
      return json({ error: 'Profile creation failed: ' + profileErr.message }, 500);
    }

    return json({ ok: true, user_id: newUser.user.id, username });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
