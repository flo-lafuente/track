'use strict';

// ════════════════════════════════════════════════════════════
//  TRACK — App logic (Supabase-powered)
// ════════════════════════════════════════════════════════════

// ─── SUPABASE CLIENT ────────────────────────────────────────
const SUPABASE_URL = 'https://qudehsselocuglbjkljs.supabase.co';
const SUPABASE_KEY = 'sb_publishable_m8I7mn35qTPuI2ztqpNrIQ_a2dt4UoO';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storage: window.localStorage }
});

// ─── STATE ──────────────────────────────────────────────────
let currentUser = null;          // { id, username, display_name, role, disabled }
let goals = null;                // current user's goals
let DB = [];                     // foods cache (loaded from foods_db)
let EX_DB = [];                  // exercises cache (loaded from exercises_db)
let workouts = {};               // { dateKey: workoutObj }
let meals = [];                  // current day in-memory meal items
let stepsCount = 0;
let stepsGoalReached = false;
let hist = {};                   // { dateKey: {k,p,c,f,steps} }
let userSessions = [];           // assigned sessions for current user (admin: all)
let currentWorkoutDate = null;
let toastTimer = null;
let saveTimers = {};             // debounce timers
let swapTargetIdx = null;
let exModalMode = 'user';
let exModalGroup = 'all';
let curMeal = null, picked = null;
let adminDraftExercises = [];
let archiveFilterUserId = null;
let calY, calM, selDay = null;

const today = new Date();
calY = today.getFullYear();
calM = today.getMonth();

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function dateKeyToISO(dk) {
  const [Y, M, D] = dk.split('-').map(Number);
  return `${Y}-${String(M+1).padStart(2,'0')}-${String(D).padStart(2,'0')}`;
}
function isoToDateKey(iso) {
  const [Y, M, D] = iso.split('-').map(Number);
  return `${Y}-${M-1}-${D}`;
}

// ─── EX_ICONS (kept inline for visual rendering) ────────────
const EX_ICONS = {
  pullup:    '<path d="M3 4h18"/><path d="M5 4v2M19 4v2"/><circle cx="12" cy="8" r="1.6"/><path d="M12 4v6M9 13l1-3 4 0 1 3M10 14l-1 5M14 14l1 5"/>',
  row:       '<circle cx="8" cy="6" r="1.6"/><path d="M8 7v3l-3 4M8 10l4 1 7 3"/><circle cx="3" cy="14" r="1.5" fill="currentColor"/><circle cx="21" cy="14" r="1.5" fill="currentColor"/>',
  latpull:   '<path d="M5 4h14M12 4v3"/><path d="M9 7h6M11 7l-1 4M13 7l1 4"/><circle cx="12" cy="13" r="1.6"/><path d="M12 14v5M9 17h6"/>',
  cablerow:  '<circle cx="6" cy="9" r="1.6"/><path d="M6 10v4M6 11l4-1 8 2M3 14h6"/><path d="M19 12v6M17 12h4"/>',
  deadlift:  '<circle cx="12" cy="4" r="1.6"/><path d="M12 5v6M10 11h4M11 11l-1 5M13 11l1 5M10 16l-1 4M14 16l1 4"/><path d="M3 18h18"/><circle cx="4" cy="18" r="1.8" fill="currentColor"/><circle cx="20" cy="18" r="1.8" fill="currentColor"/>',
  rdl:       '<circle cx="9" cy="5" r="1.6"/><path d="M9 6v6l-1 7M9 12h3M11 12l1 7"/><path d="M3 16h12"/><circle cx="3" cy="16" r="1.6" fill="currentColor"/><circle cx="15" cy="16" r="1.6" fill="currentColor"/>',
  squat:     '<path d="M3 6h18"/><circle cx="3" cy="6" r="1.6" fill="currentColor"/><circle cx="21" cy="6" r="1.6" fill="currentColor"/><circle cx="12" cy="6" r="1.6"/><path d="M12 7v3M9 14l3-4 3 4M9 14v5M15 14v5M9 19h6"/>',
  frontsquat:'<circle cx="12" cy="5" r="1.6"/><path d="M12 6v3M9 14l3-5 3 5M9 14v5M15 14v5M9 19h6M9 9h6"/><circle cx="9" cy="9" r="1.5" fill="currentColor"/><circle cx="15" cy="9" r="1.5" fill="currentColor"/>',
  legpress:  '<path d="M3 8h6v8H3z"/><path d="M9 12l4 1 6 5"/><circle cx="13" cy="13" r="1.6"/><path d="M19 18l3 0M19 18v-3"/>',
  lunge:     '<circle cx="10" cy="4" r="1.6"/><path d="M10 5v6M10 11l-3 8M10 11l5 6"/><path d="M5 19h4M14 17h3"/>',
  bsplit:    '<circle cx="9" cy="4" r="1.6"/><path d="M9 5v6M9 11l-2 8M9 11l4 6"/><path d="M16 17h4M5 19h4M16 17v-2"/>',
  legcurl:   '<path d="M3 14h12"/><circle cx="3" cy="14" r="1.6"/><path d="M15 14l3-3M15 14v5"/><circle cx="18" cy="11" r="1.5" fill="currentColor"/>',
  legext:    '<rect x="3" y="6" width="6" height="6" rx="1"/><circle cx="6" cy="9" r="1.6"/><path d="M6 12v3M6 15h12M18 15v-4"/><circle cx="18" cy="11" r="1.5" fill="currentColor"/>',
  calfraise: '<path d="M9 4v12"/><path d="M9 16l-3 3h12l-3-3"/><path d="M3 19h18"/>',
  hipthrust: '<path d="M3 14h6M15 14h6"/><path d="M9 14l3-4 3 4"/><circle cx="12" cy="9" r="1.6"/><path d="M9 6h6"/><circle cx="9" cy="6" r="1.5" fill="currentColor"/><circle cx="15" cy="6" r="1.5" fill="currentColor"/>',
  ohp:       '<circle cx="12" cy="10" r="1.6"/><path d="M12 11v8M9 4h6M9 4v3l3 1 3-1V4"/><path d="M5 4h2M17 4h2"/><path d="M9 14h6"/>',
  dbpress:   '<circle cx="12" cy="9" r="1.6"/><path d="M12 10v8M5 5l3 1 0 4M19 5l-3 1 0 4M8 6l-1-1M16 6l1-1"/>',
  lateral:   '<circle cx="12" cy="6" r="1.6"/><path d="M12 7v6M4 9l8-1 8 1"/><circle cx="4" cy="9" r="1.5" fill="currentColor"/><circle cx="20" cy="9" r="1.5" fill="currentColor"/><path d="M9 13h6"/>',
  front:     '<circle cx="9" cy="5" r="1.6"/><path d="M9 6v8M9 8l9 1"/><circle cx="18" cy="9" r="1.5" fill="currentColor"/>',
  rearfly:   '<circle cx="12" cy="11" r="1.6"/><path d="M12 12v6M4 6l8 4 8-4"/><circle cx="4" cy="6" r="1.5" fill="currentColor"/><circle cx="20" cy="6" r="1.5" fill="currentColor"/>',
  upright:   '<circle cx="12" cy="4" r="1.6"/><path d="M12 5v3M9 8h6M11 8v4M13 8v4M9 12h6M12 12v6"/>',
  facepull:  '<circle cx="12" cy="8" r="1.6"/><path d="M12 9v9M3 6l9 1 9-1M5 5l-2 1M19 5l2 1M9 14h6"/>',
  shrug:     '<circle cx="12" cy="5" r="1.6"/><path d="M9 7c0-1 6-1 6 0M9 7l-1 4M15 7l1 4M9 11v8M15 11v8"/>',
  bench:     '<path d="M3 14h18"/><path d="M3 14v4M21 14v4M5 14v-3M19 14v-3"/><circle cx="3" cy="11" r="1.6" fill="currentColor"/><circle cx="21" cy="11" r="1.6" fill="currentColor"/><path d="M5 18v2M19 18v2M9 17h6"/>',
  incline:   '<path d="M3 18l18-6"/><path d="M3 18v2M21 12v2M5 17l-1-3M19 13l1-3"/><circle cx="3" cy="14" r="1.5" fill="currentColor"/><circle cx="21" cy="8" r="1.5" fill="currentColor"/><path d="M9 15h6"/>',
  decline:   '<path d="M3 12l18 6"/><path d="M3 12v2M21 18v2M5 13l-1 3M19 17l1 3"/><circle cx="3" cy="8" r="1.5" fill="currentColor"/><circle cx="21" cy="14" r="1.5" fill="currentColor"/><path d="M9 15h6"/>',
  fly:       '<circle cx="12" cy="7" r="1.6"/><path d="M12 8v6"/><path d="M4 12c2-3 5-4 8-3 3-1 6 0 8 3"/><circle cx="4" cy="12" r="1.5" fill="currentColor"/><circle cx="20" cy="12" r="1.5" fill="currentColor"/>',
  pushup:    '<circle cx="5" cy="9" r="1.6"/><path d="M6 10l13 5"/><path d="M4 11v5M19 15v4M14 14h7"/>',
  dip:       '<path d="M3 9h7M14 9h7"/><circle cx="12" cy="11" r="1.6"/><path d="M12 12v5M10 9l2 3M14 9l-2 3M10 17h4M3 9v3M21 9v3"/>',
  pecdeck:   '<path d="M5 5v14M19 5v14"/><path d="M9 8c2 0 2 8 0 8M15 8c-2 0-2 8 0 8"/><path d="M3 12h2M19 12h2"/>',
  curl:      '<circle cx="9" cy="5" r="1.6"/><path d="M9 6v7M9 13l4-1"/><circle cx="14" cy="11" r="1.6" fill="currentColor"/><path d="M9 13l-1 6"/>',
  hammer:    '<circle cx="12" cy="5" r="1.6"/><path d="M12 6v6M12 12l-3 0M12 12l3 0"/><path d="M7 11v3M9 11v3M15 11v3M17 11v3"/>',
  preacher:  '<rect x="6" y="11" width="12" height="3" rx="1"/><path d="M9 11l1-3 4 0 1 3M11 8l1-3M13 8l-1-3"/><circle cx="12" cy="14" r="1.5" fill="currentColor"/>',
  triceps:   '<circle cx="12" cy="6" r="1.6"/><path d="M12 7v6M12 10l4-4"/><circle cx="17" cy="5" r="1.6" fill="currentColor"/><path d="M12 13v6"/>',
  pushdown:  '<path d="M3 4h18M12 4v6"/><circle cx="12" cy="11" r="1.6"/><path d="M12 12v7M9 15h6M15 15l3-3M9 15l-3-3"/>',
  skull:     '<path d="M3 18h18"/><path d="M5 18v-3M19 18v-3"/><circle cx="6" cy="13" r="1.6"/><path d="M7 13l9-1"/><path d="M16 12l3-2"/><circle cx="19" cy="9" r="1.5" fill="currentColor"/>',
  crunch:    '<circle cx="6" cy="11" r="1.6"/><path d="M6 12l4-1 4 3"/><path d="M3 18h18"/><path d="M18 18l-4-4"/>',
  plank:     '<circle cx="5" cy="9" r="1.6"/><path d="M6 9l13 6M19 15l2 0M5 11v4M19 15v4M14 14h7"/>',
  legraise:  '<circle cx="5" cy="14" r="1.6"/><path d="M6 14h6l3-8M15 6l2-2M3 18h18"/>',
  twist:     '<circle cx="12" cy="6" r="1.6"/><path d="M12 7v4M8 11h8M9 11l-3 4M15 11l3 4M9 16h6"/><path d="M5 19h14"/>',
  mtnclimb:  '<circle cx="5" cy="9" r="1.6"/><path d="M6 9l8 4 5-1M14 13l-4 4M19 12v6M5 11v4"/>',
  chop:      '<circle cx="9" cy="5" r="1.6"/><path d="M9 6v6M9 9l8-4M17 5l3-1M9 12l-2 8M9 12l3 7"/>',
  abwheel:   '<circle cx="6" cy="14" r="1.6"/><circle cx="18" cy="17" r="3"/><path d="M7 14l11 1M3 18h12"/>',
  goblet:    '<circle cx="12" cy="6" r="1.6"/><path d="M12 7v3M10 10h4l-1 3h-2zM10 13l-1 3 1 5M14 13l1 3-1 5"/>',
  pistol:    '<circle cx="9" cy="4" r="1.6"/><path d="M9 5v6l-1 5M9 11l5 1 4-3M5 17h6"/>',
  bridge:    '<path d="M3 16h6M15 16h6"/><path d="M9 16l3-6 3 6"/><circle cx="12" cy="9" r="1.6"/>',
  gmorning:  '<circle cx="6" cy="6" r="1.6"/><path d="M7 6h12M7 8l-1 4 1 7M5 14h4"/><circle cx="19" cy="6" r="1.5" fill="currentColor"/><circle cx="11" cy="6" r="1.5" fill="currentColor"/>',
  kickback:  '<circle cx="6" cy="6" r="1.6"/><path d="M7 7l5 4 8-2M19 9l2-1M6 8l-1 4 2 7"/>',
  closegrip: '<path d="M3 12h18"/><circle cx="3" cy="12" r="1.6" fill="currentColor"/><circle cx="21" cy="12" r="1.6" fill="currentColor"/><path d="M9 12v3M15 12v3M11 15h2"/>',
  spider:    '<path d="M3 16l9-5 9 2"/><circle cx="11" cy="9" r="1.6"/><path d="M11 10l3 3M14 13l3-2"/><circle cx="17" cy="11" r="1.5" fill="currentColor"/>',
  stepup:    '<path d="M3 18h6v-4h6v-4h6"/><circle cx="12" cy="8" r="1.6"/><path d="M12 9v3"/>',
  pushpress: '<circle cx="12" cy="9" r="1.6"/><path d="M12 10v4M12 13l-3 6M12 13l3 6M9 6h6M11 6v3M13 6v3"/><path d="M5 6h2M17 6h2"/>',
  forearm:   '<path d="M5 5l7 5M12 10l3 3"/><circle cx="15" cy="13" r="1.6" fill="currentColor"/><path d="M5 5l-1 3M12 10l-2 1"/>',
  hollow:    '<path d="M3 14c2-3 16-3 18 0"/><circle cx="6" cy="9" r="1.6"/><path d="M6 10l5-1 4 1"/>',
  bird:      '<circle cx="6" cy="10" r="1.6"/><path d="M3 14h6M9 14l3-2 6 2"/><path d="M15 12l3-3M5 14l-2 4M9 14v4"/>',
};
function exIcon(id) {
  const path = EX_ICONS[id] || EX_ICONS.pushup;
  return `<svg viewBox="0 0 24 24">${path}</svg>`;
}

const GROUPS = [
  {id:'all',  label:'Tous'},
  {id:'back', label:'Dos'},
  {id:'legs', label:'Jambes'},
  {id:'shoulders', label:'Épaules'},
  {id:'chest', label:'Pecs'},
  {id:'arms', label:'Bras'},
  {id:'abs',  label:'Abdos'},
];
const GROUP_LABEL = {back:'Dos', legs:'Jambes', shoulders:'Épaules', chest:'Pecs', arms:'Bras', abs:'Abdos'};
const DEFAULT_MEALS = [
  {id:'bp',label:'Petit-déjeuner',items:[]},
  {id:'dj',label:'Déjeuner',items:[]},
  {id:'co',label:'Collation',items:[]},
  {id:'di',label:'Dîner',items:[]},
];
const DEFAULT_GOALS = {k:2000, p:150, c:220, f:65, steps:10000};

// ─── HELPERS ────────────────────────────────────────────────
function esc(s) { const d=document.createElement('div'); d.textContent=s; return d.innerHTML; }
function toast(msg) {
  const t=document.getElementById('toast');
  t.textContent=msg; t.classList.add('show');
  if(toastTimer) clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>t.classList.remove('show'), 2400);
}
function clearFieldErrs() {
  document.querySelectorAll('.field.err').forEach(f=>f.classList.remove('err'));
}
function fieldErr(id, errId, msg) {
  document.getElementById(id).classList.add('err');
  if(msg) document.getElementById(errId).textContent=msg;
}
function isAdmin() { return currentUser?.role === 'admin'; }
function debounce(key, fn, delay=400) {
  if(saveTimers[key]) clearTimeout(saveTimers[key]);
  saveTimers[key] = setTimeout(fn, delay);
}

// ─── API LAYER ──────────────────────────────────────────────
const api = {
  // — AUTH —
  async signIn(username, password) {
    const email = `${username.toLowerCase()}@track.app`;
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },
  async signOut() { await sb.auth.signOut(); },
  async getSession() { const { data } = await sb.auth.getSession(); return data.session; },

  // — PROFILES —
  async getMyProfile() {
    const { data: { user } } = await sb.auth.getUser();
    if(!user) return null;
    const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).single();
    if(error) throw error;
    return data;
  },
  async getAllProfiles() {
    const { data, error } = await sb.from('profiles').select('*').order('created_at');
    if(error) throw error;
    return data || [];
  },
  async updateProfile(userId, fields) {
    const { error } = await sb.from('profiles').update(fields).eq('id', userId);
    if(error) throw error;
  },
  async deleteProfile(userId) {
    // Cascade : profiles → goals/workouts/sessions/etc all auto-deleted via FK
    // But auth.users needs Edge Function. For now we just delete profile row
    // (auth user will linger but can't login since profile gone, RLS won't allow access)
    const { error } = await sb.from('profiles').delete().eq('id', userId);
    if(error) throw error;
  },

  // — ADMIN: CREATE USER (via Edge Function) —
  async createUser(username, displayName, password) {
    const { data, error } = await sb.functions.invoke('admin-create-user', {
      body: { username, display_name: displayName, password }
    });
    if(error) throw error;
    if(data?.error) throw new Error(data.error);
    return data;
  },

  // — GOALS —
  async getGoals(userId) {
    const { data, error } = await sb.from('goals').select('*').eq('user_id', userId).maybeSingle();
    if(error) throw error;
    return data || { ...DEFAULT_GOALS, user_id: userId, locked_by_admin: false };
  },
  async upsertGoals(userId, vals) {
    const row = { user_id: userId, ...vals };
    const { error } = await sb.from('goals').upsert(row, { onConflict: 'user_id' });
    if(error) throw error;
  },
  async lockUserGoals(userId, vals) {
    const row = { user_id: userId, ...vals, locked_by_admin: true, locked_at: new Date().toISOString() };
    const { error } = await sb.from('goals').upsert(row, { onConflict: 'user_id' });
    if(error) throw error;
  },
  async unlockUserGoals(userId) {
    const { error } = await sb.from('goals').update({ locked_by_admin: false, locked_at: null }).eq('user_id', userId);
    if(error) throw error;
  },

  // — HISTORY —
  async getHistory(userId) {
    const { data, error } = await sb.from('history').select('*').eq('user_id', userId);
    if(error) throw error;
    const out = {};
    (data||[]).forEach(r => {
      out[r.date_key] = {
        k: r.k, p: r.p, c: r.c, f: r.f, steps: r.steps,
        meals: Array.isArray(r.meals) ? r.meals : null,
      };
    });
    return out;
  },
  async upsertHistoryDay(userId, dateKey, vals) {
    const row = {
      user_id: userId,
      date_key: dateKey,
      k: vals.k, p: vals.p, c: vals.c, f: vals.f, steps: vals.steps,
      meals: vals.meals || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await sb.from('history').upsert(row, { onConflict: 'user_id,date_key' });
    if(error) throw error;
  },

  // — FOODS —
  async getFoods() {
    const { data, error } = await sb.from('foods_db').select('*').order('name');
    if(error) throw error;
    return (data||[]).map(f => ({ id:f.id, name:f.name, kcal:Number(f.kcal), p:Number(f.p), c:Number(f.c), f:Number(f.f) }));
  },
  async addFood(food) {
    const { data, error } = await sb.from('foods_db').insert({
      name: food.name, kcal: food.kcal, p: food.p, c: food.c, f: food.f, is_default: false
    }).select().single();
    if(error) throw error;
    return { id:data.id, name:data.name, kcal:Number(data.kcal), p:Number(data.p), c:Number(data.c), f:Number(data.f) };
  },

  // — EXERCISES —
  async getExercises() {
    const { data, error } = await sb.from('exercises_db').select('*').order('name');
    if(error) throw error;
    return (data||[]).map(e => ({ id:e.id, name:e.name, group:e.group, icon:e.icon_id }));
  },

  // — WORKOUTS —
  async getWorkouts(userId) {
    const { data, error } = await sb.from('workouts').select('*').eq('user_id', userId);
    if(error) throw error;
    const out = {};
    (data||[]).forEach(w => {
      out[w.date_key] = {
        id: w.id,
        fromAdmin: w.from_admin,
        sessionId: w.session_id,
        coachMsg: w.coach_msg,
        coachName: w.coach_name,
        exercises: w.exercises || [],
        validated: w.validated,
        validatedAt: w.validated_at,
      };
    });
    return out;
  },
  async upsertWorkout(userId, dateKey, w) {
    const row = {
      user_id: userId,
      date_key: dateKey,
      date_iso: dateKeyToISO(dateKey),
      from_admin: !!w.fromAdmin,
      session_id: w.sessionId || null,
      coach_msg: w.coachMsg || null,
      coach_name: w.coachName || null,
      exercises: w.exercises || [],
      validated: !!w.validated,
      validated_at: w.validatedAt || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await sb.from('workouts').upsert(row, { onConflict: 'user_id,date_key' });
    if(error) throw error;
  },
  async deleteWorkout(userId, dateKey) {
    const { error } = await sb.from('workouts').delete().eq('user_id', userId).eq('date_key', dateKey);
    if(error) throw error;
  },

  // — ASSIGNED SESSIONS —
  async getMyAssignedSessions(userId) {
    const { data, error } = await sb.from('assigned_sessions').select('*').eq('user_id', userId).order('date_iso', { ascending: false });
    if(error) throw error;
    return (data||[]).map(mapSession);
  },
  async getAllAssignedSessions() {
    const { data, error } = await sb.from('assigned_sessions').select('*').order('date_iso', { ascending: false });
    if(error) throw error;
    return (data||[]).map(mapSession);
  },
  async assignSession(userId, dateKey, message, exercises, fromId, fromName) {
    // Replace any existing session for that user+dateKey
    await sb.from('assigned_sessions').delete().eq('user_id', userId).eq('date_key', dateKey);
    const row = {
      user_id: userId,
      date_key: dateKey,
      date_iso: dateKeyToISO(dateKey),
      message: message || null,
      from_id: fromId,
      from_name: fromName,
      exercises: exercises,
      validated: false,
    };
    const { data, error } = await sb.from('assigned_sessions').insert(row).select().single();
    if(error) throw error;
    return mapSession(data);
  },
  async unassignSession(sessionId) {
    const { error } = await sb.from('assigned_sessions').delete().eq('id', sessionId);
    if(error) throw error;
  },
  async markSessionValidated(sessionId, validated) {
    const fields = validated
      ? { validated: true, validated_at: new Date().toISOString() }
      : { validated: false, validated_at: null };
    const { error } = await sb.from('assigned_sessions').update(fields).eq('id', sessionId);
    if(error) throw error;
  },

  // — ARCHIVES —
  async archiveSession(session, userWorkout) {
    // Insert archived_sessions row + delete from assigned_sessions
    const arc = {
      user_id: session.userId,
      date_key: session.dateKey,
      date_iso: session.dateISO,
      message: session.message,
      from_name: session.fromName,
      exercises: userWorkout?.exercises || session.exercises,
      validated: !!userWorkout?.validated,
      validated_at: userWorkout?.validatedAt || null,
      user_snapshot: { user_workout: userWorkout || null }
    };
    const { error: insErr } = await sb.from('archived_sessions').insert(arc);
    if(insErr) throw insErr;
    const { error: delErr } = await sb.from('assigned_sessions').delete().eq('id', session.id);
    if(delErr) throw delErr;
  },
  async getAllArchives() {
    const { data, error } = await sb.from('archived_sessions').select('*').order('archived_at', { ascending: false });
    if(error) throw error;
    return (data||[]).map(a => ({
      id: a.id,
      userId: a.user_id,
      dateKey: a.date_key,
      dateISO: a.date_iso,
      message: a.message,
      fromName: a.from_name,
      exercises: a.exercises || [],
      validated: a.validated,
      validatedAt: a.validated_at,
      archivedAt: a.archived_at,
      userWorkout: a.user_snapshot?.user_workout || null,
    }));
  },
  async deleteArchive(archiveId) {
    const { error } = await sb.from('archived_sessions').delete().eq('id', archiveId);
    if(error) throw error;
  },
};

function mapSession(s) {
  return {
    id: s.id,
    userId: s.user_id,
    dateKey: s.date_key,
    dateISO: s.date_iso,
    message: s.message,
    fromId: s.from_id,
    fromName: s.from_name,
    exercises: s.exercises || [],
    validated: s.validated,
    validatedAt: s.validated_at,
    createdAt: s.created_at,
  };
}

// ════════════════════════════════════════════════════════════
//  AUTH FLOW
// ════════════════════════════════════════════════════════════
function setupAuthHero() {
  const hero = document.getElementById('auth-hero');
  if(!hero) return;
  const text = hero.dataset.text || hero.textContent || 'Track';
  hero.dataset.text = text;
  hero.innerHTML = '';
  text.split('').forEach((ch,i)=>{
    const span = document.createElement('span');
    span.textContent = ch===' ' ? ' ' : ch;
    span.style.setProperty('--i', i);
    hero.appendChild(span);
  });
}
function showAuth() {
  document.getElementById('s-setup').style.display='none';
  document.getElementById('s-auth').style.display='flex';
  document.getElementById('main-nav').style.display='none';
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('on'));
  setupAuthHero();
}

async function doLogin() {
  clearFieldErrs();
  const username = document.getElementById('login-user').value.trim().toLowerCase();
  const pw       = document.getElementById('login-pw').value;
  if(!username) { fieldErr('f-login-user','e-login-user','Pseudo requis'); return; }
  if(!pw)       { fieldErr('f-login-pw','e-login-pw','Mot de passe requis'); return; }
  const btn = document.querySelector('#s-auth .auth-btn');
  if(btn) btn.disabled = true;
  try {
    await api.signIn(username, pw);
    const profile = await api.getMyProfile();
    if(!profile) throw new Error('Profil introuvable');
    if(profile.disabled) {
      await api.signOut();
      fieldErr('f-login-user','e-login-user','Ce compte est désactivé');
      return;
    }
    await loginSuccess(profile);
  } catch(err) {
    console.error(err);
    fieldErr('f-login-pw','e-login-pw','Identifiants incorrects');
  } finally {
    if(btn) btn.disabled = false;
  }
}

async function loginSuccess(profile) {
  currentUser = profile;
  document.getElementById('s-setup').style.display='none';
  document.getElementById('s-auth').style.display='none';
  document.getElementById('main-nav').style.display='flex';
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('on'));
  document.getElementById('s-journal').classList.add('on');
  document.querySelectorAll('.nt').forEach(n=>n.classList.remove('on'));
  document.getElementById('nt-journal').classList.add('on');
  await initApp();
  maybeShowCoachNotification();
}

async function doLogout() {
  await api.signOut();
  currentUser = null;
  goals = null; DB = []; EX_DB = [];
  workouts = {}; meals = []; hist = {}; userSessions = [];
  stepsCount = 0; stepsGoalReached = false;
  closeProfile(); closeAdminPanel();
  closeSessionsPanel?.(); closeArchivesPanel?.(); closeGoalsPanel?.();
  document.getElementById('login-user').value='';
  document.getElementById('login-pw').value='';
  clearFieldErrs();
  showAuth();
  toast('À bientôt !');
}

// ════════════════════════════════════════════════════════════
//  INIT APP — load all user data
// ════════════════════════════════════════════════════════════
async function initApp() {
  try {
    // Load core data in parallel
    const [foods, exos, userGoals, userHist, userWorkouts, sessionsList] = await Promise.all([
      api.getFoods(),
      api.getExercises(),
      api.getGoals(currentUser.id),
      api.getHistory(currentUser.id),
      api.getWorkouts(currentUser.id),
      isAdmin() ? api.getAllAssignedSessions() : api.getMyAssignedSessions(currentUser.id),
    ]);
    DB = foods;
    EX_DB = exos;
    goals = {
      k: userGoals.k ?? DEFAULT_GOALS.k,
      p: userGoals.p ?? DEFAULT_GOALS.p,
      c: userGoals.c ?? DEFAULT_GOALS.c,
      f: userGoals.f ?? DEFAULT_GOALS.f,
      steps: userGoals.steps ?? DEFAULT_GOALS.steps,
      lockedByAdmin: !!userGoals.locked_by_admin,
      lockedAt: userGoals.locked_at,
    };
    hist = userHist;
    workouts = userWorkouts;
    userSessions = sessionsList;

    // Today's history (if exists, populate steps + meals)
    const tk = todayKey();
    const todayHist = hist[tk];
    stepsCount = todayHist?.steps || 0;
    stepsGoalReached = stepsCount >= (goals.steps||10000);
    currentWorkoutDate = tk;

    // Restore today's meals if persisted, otherwise empty defaults
    if (todayHist?.meals && Array.isArray(todayHist.meals) && todayHist.meals.length === DEFAULT_MEALS.length) {
      meals = todayHist.meals.map(m => ({
        id: m.id,
        label: m.label,
        items: Array.isArray(m.items) ? m.items : [],
      }));
    } else {
      meals = DEFAULT_MEALS.map(m=>({...m, items:[]}));
    }

    // Apply assigned session for today (if any and not yet received in workouts)
    await applyAssignedSession(tk);

    updateAvatar();
    updateDateLabel();
    loadGoalsForm();
    document.getElementById('steps-input').value = stepsCount;
    document.getElementById('steps-cb').checked = stepsGoalReached;
    document.getElementById('steps-kcal').textContent = `−${Math.round(stepsCount*0.04)} kcal`;
    updateJournal();
    renderWorkout();

    // Admin-only UI
    document.getElementById('admin-food-controls').style.display = isAdmin() ? 'block' : 'none';
    document.getElementById('pp-admin-section').style.display    = isAdmin() ? 'block' : 'none';
    document.getElementById('nt-ali').style.display = isAdmin() ? '' : 'none';
  } catch(err) {
    console.error('initApp error:', err);
    toast('Erreur de chargement, réessaye');
  }
}

async function applyAssignedSession(dateKey) {
  if(!currentUser || isAdmin()) return;
  const incoming = userSessions.find(s => s.dateKey === dateKey);
  if(!incoming) return;
  const existing = workouts[dateKey];
  if(existing && existing.sessionId === incoming.id) return; // already received
  // Inject the assigned session as a workout for the user
  const w = {
    fromAdmin: true,
    sessionId: incoming.id,
    coachMsg:  incoming.message || '',
    coachName: incoming.fromName || 'Admin',
    exercises: incoming.exercises.map(e=>({
      exId: e.exId,
      sets: [{reps:'',weight:''},{reps:'',weight:''},{reps:'',weight:''}]
    })),
    validated: incoming.validated,
    validatedAt: incoming.validatedAt,
  };
  workouts[dateKey] = w;
  await api.upsertWorkout(currentUser.id, dateKey, w);
}

// ════════════════════════════════════════════════════════════
//  AVATAR & DATE
// ════════════════════════════════════════════════════════════
function updateAvatar() {
  const initial = (currentUser?.display_name||'?')[0].toUpperCase();
  document.getElementById('user-avatar').textContent = initial;
  const a2 = document.getElementById('user-avatar-2');
  if(a2) a2.textContent = initial;
  const hour = new Date().getHours();
  const greet = hour<12 ? 'Bonjour' : hour<18 ? 'Bon après-midi' : 'Bonsoir';
  const fname = currentUser?.display_name?.split(' ')[0] || '';
  document.getElementById('j-greeting').textContent = greet + (fname?', '+fname:'');
}
function updateDateLabel() {
  const days=['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
  const months=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  const d = new Date();
  const dateStr = `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
  document.getElementById('j-date').textContent = dateStr;
  const td = document.getElementById('t-date');
  if(td) td.textContent = dateStr;
}

// ════════════════════════════════════════════════════════════
//  STEPS
// ════════════════════════════════════════════════════════════
function updateSteps(val) {
  stepsCount = parseInt(val)||0;
  const burned = Math.round(stepsCount * 0.04);
  document.getElementById('steps-kcal').textContent = `−${burned} kcal`;
  const cb = document.getElementById('steps-cb');
  const reached = stepsCount >= (goals.steps||10000);
  if(reached !== stepsGoalReached) {
    stepsGoalReached = reached;
    cb.checked = reached;
    if(reached) toast('Objectif de pas atteint !');
  }
  schedulePersistDay();
}
function toggleStepsGoal(checked) {
  if(checked) {
    stepsCount = goals.steps || 10000;
    document.getElementById('steps-input').value = stepsCount;
    document.getElementById('steps-kcal').textContent = `−${Math.round(stepsCount*0.04)} kcal`;
    stepsGoalReached = true;
    toast('Objectif atteint !');
  } else {
    stepsCount = 0;
    document.getElementById('steps-input').value = 0;
    document.getElementById('steps-kcal').textContent = `−0 kcal`;
    stepsGoalReached = false;
  }
  schedulePersistDay();
}

// ════════════════════════════════════════════════════════════
//  TOTALS & JOURNAL
// ════════════════════════════════════════════════════════════
function totals() {
  let k=0,p=0,c=0,f=0;
  meals.forEach(m=>m.items.forEach(i=>{
    const r=i.qty/100;
    k+=i.food.kcal*r; p+=i.food.p*r; c+=i.food.c*r; f+=i.food.f*r;
  }));
  return { k:Math.round(k), p:Math.round(p), c:Math.round(c), f:Math.round(f) };
}
function schedulePersistDay() {
  const tk = todayKey();
  const t = totals();
  hist[tk] = { ...t, steps: stepsCount, meals: meals };
  debounce('persistDay', async () => {
    try { await api.upsertHistoryDay(currentUser.id, tk, { ...t, steps: stepsCount, meals: meals }); }
    catch(err) { console.error('persistDay error:', err); }
  }, 600);
}

let numAnimRAF = {};
function animateNum(id, target) {
  const el = document.getElementById(id);
  const start = parseInt(el.textContent)||0;
  if(start===target) return;
  if(numAnimRAF[id]) cancelAnimationFrame(numAnimRAF[id]);
  const dur=600, t0=performance.now();
  function step(now) {
    const progress = Math.min((now-t0)/dur,1);
    const ease = 1-Math.pow(1-progress,3);
    el.textContent = Math.round(start+(target-start)*ease);
    if(progress<1) numAnimRAF[id]=requestAnimationFrame(step);
  }
  numAnimRAF[id]=requestAnimationFrame(step);
}

function updateJournal() {
  const t = totals();
  schedulePersistDay();
  animateNum('j-kcal', t.k);
  const rem = goals.k - t.k;
  document.getElementById('j-rem').textContent = rem>=0 ? `−${rem} rest.` : `+${-rem} dép.`;
  const pct = Math.min(t.k/goals.k,1)*100;
  const progEl = document.getElementById('j-prog');
  progEl.style.strokeDashoffset = (100 - Math.min(pct,100)).toString();
  progEl.classList.toggle('over', pct>=100);
  document.getElementById('j-p').textContent  = t.p+'g';
  document.getElementById('j-c').textContent  = t.c+'g';
  document.getElementById('j-f').textContent  = t.f+'g';
  document.getElementById('j-pg').textContent = '/ '+goals.p+'g';
  document.getElementById('j-cg').textContent = '/ '+goals.c+'g';
  document.getElementById('j-fg').textContent = '/ '+goals.f+'g';
  const setMacRing = (containerId, val, max) => {
    const r = document.getElementById(containerId);
    if(!r) return;
    const ring = r.querySelector('.mac-ring-prog');
    if(!ring) return;
    const p = max>0 ? Math.min(val/max,1)*100 : 0;
    ring.style.strokeDashoffset = (100 - p).toString();
  };
  setMacRing('j-p-ring', t.p, goals.p);
  setMacRing('j-c-ring', t.c, goals.c);
  setMacRing('j-f-ring', t.f, goals.f);
  renderMeals();
}

function renderMeals() {
  const w = document.getElementById('meals-wrap');
  w.innerHTML='';
  meals.forEach(meal=>{
    const mk=Math.round(meal.items.reduce((s,i)=>s+i.food.kcal*i.qty/100,0));
    const rows = meal.items.length
      ? meal.items.map((it,idx)=>{
          const ik=Math.round(it.food.kcal*it.qty/100);
          return `<div class="fi-row">
            <div><div class="fi-name">${esc(it.food.name)}</div><div class="fi-qty">${it.qty}g</div></div>
            <div class="fi-r2"><span class="fi-k">${ik}</span><button class="fi-del" onclick="delItem('${meal.id}',${idx})">✕</button></div>
          </div>`;
        }).join('')
      : `<div class="meal-empty">Aucun aliment ajouté</div>`;
    const el=document.createElement('div');
    el.className='meal-group';
    el.innerHTML=`<div class="meal-sep"></div><div class="meal-h">
      <span class="meal-name">${meal.label}</span>
      <div class="meal-r"><span class="meal-k">${mk>0?mk+' kcal':''}</span>
      <button class="add-meal-btn" onclick="openModal('${meal.id}')">+</button></div>
    </div>${rows}`;
    w.appendChild(el);
  });
}

function delItem(mid, idx) {
  meals.find(x=>x.id===mid).items.splice(idx,1);
  updateJournal();
}

// ════════════════════════════════════════════════════════════
//  MODAL FOOD
// ════════════════════════════════════════════════════════════
function openModal(mid) {
  curMeal=mid; picked=null;
  document.getElementById('modal-q').value='';
  document.getElementById('qty-wrap').style.display='none';
  document.getElementById('modal-title').textContent='Ajouter — '+meals.find(x=>x.id===mid).label;
  filterModal('');
  document.getElementById('modal').classList.add('on');
  setTimeout(()=>document.getElementById('modal-q').focus(),250);
}
function closeModal(e) {
  if(e.target===document.getElementById('modal')) document.getElementById('modal').classList.remove('on');
}
function filterModal(q) {
  const f=DB.filter(x=>x.name.toLowerCase().includes(q.toLowerCase()));
  document.getElementById('modal-list').innerHTML = f.length
    ? f.slice(0,200).map(x=>`<div class="f-opt${picked?.id===x.id?' picked':''}" id="fo-${x.id}" onclick="pickFood('${x.id}')">
        <div><div class="f-opt-n">${esc(x.name)}</div><div class="f-opt-i">P:${x.p} G:${x.c} L:${x.f} /100g</div></div>
        <span class="f-opt-k">${x.kcal}</span>
      </div>`).join('')
    : '<div style="padding:16px 8px;font-size:13px;color:var(--hint);text-align:center">Aucun résultat</div>';
}
function pickFood(id) {
  picked=DB.find(x=>x.id===id);
  document.querySelectorAll('.f-opt').forEach(el=>el.classList.remove('picked'));
  const el=document.getElementById('fo-'+id);
  if(el) el.classList.add('picked');
  document.getElementById('qty-wrap').style.display='block';
  document.getElementById('qty-v').value=100;
  document.getElementById('qty-v').focus();
}
function confirmAdd() {
  if(!picked||!curMeal) return;
  const qty=parseFloat(document.getElementById('qty-v').value)||100;
  meals.find(x=>x.id===curMeal).items.push({food:picked,qty});
  document.getElementById('modal').classList.remove('on');
  updateJournal();
  toast(`${picked.name} — ${Math.round(picked.kcal*qty/100)} kcal`);
}

// ════════════════════════════════════════════════════════════
//  WORKOUT
// ════════════════════════════════════════════════════════════
function getEx(id) { return EX_DB.find(e=>e.id===id); }
function getCurrentWorkout() {
  if(!workouts[currentWorkoutDate]) workouts[currentWorkoutDate] = { exercises: [] };
  return workouts[currentWorkoutDate];
}
function persistCurrentWorkout() {
  const w = getCurrentWorkout();
  debounce('workout-'+currentWorkoutDate, async () => {
    try {
      if((!w.exercises || w.exercises.length===0) && !w.fromAdmin) {
        await api.deleteWorkout(currentUser.id, currentWorkoutDate);
        delete workouts[currentWorkoutDate];
      } else {
        await api.upsertWorkout(currentUser.id, currentWorkoutDate, w);
      }
    } catch(err) { console.error('persistWorkout:', err); toast('Erreur de sauvegarde'); }
  }, 500);
}

function renderWorkout() {
  updateDateLabel();
  const initial = (currentUser?.display_name||'?')[0].toUpperCase();
  const a2 = document.getElementById('user-avatar-2');
  if(a2) a2.textContent = initial;

  const w = getCurrentWorkout();
  const coachWrap = document.getElementById('coach-msg-wrap');
  if(w.fromAdmin && w.coachMsg) {
    const cInit = (w.coachName||'A')[0].toUpperCase();
    coachWrap.innerHTML = `<div class="coach-card">
      <div class="coach-ico">${esc(cInit)}</div>
      <div class="coach-body">
        <div class="coach-label">Recommandé par ${esc(w.coachName||'Admin')}</div>
        <div class="coach-msg">${esc(w.coachMsg)}</div>
      </div>
    </div>`;
  } else { coachWrap.innerHTML=''; }

  const wrap = document.getElementById('train-content');
  const validateWrap = document.getElementById('validate-wrap');
  if(!w.exercises || w.exercises.length===0) {
    wrap.innerHTML = `<div class="train-empty">
      <div class="train-empty-ico">
        <svg viewBox="0 0 24 24"><path d="M6 6v12M18 6v12M3 9v6M21 9v6M6 12h12"/></svg>
      </div>
      Aucun exercice pour aujourd'hui.<br/>Ajoute-en pour démarrer ta séance.
    </div>`;
    if(validateWrap) validateWrap.innerHTML='';
    return;
  }

  wrap.innerHTML = w.exercises.map((wex, exIdx)=>{
    const ex = getEx(wex.exId);
    if(!ex) return '';
    const setsCount = (wex.sets||[]).length;
    const summary = setsCount ? `${setsCount} ×` : '';
    const setsHtml = (wex.sets||[]).map((s, sIdx)=>`
      <div class="set-row">
        <div class="set-n">#${sIdx+1}</div>
        <input class="set-i" type="number" inputmode="numeric" placeholder="reps" value="${s.reps??''}" oninput="updateSet(${exIdx},${sIdx},'reps',this.value)"/>
        <input class="set-i" type="number" inputmode="decimal" step="0.5" placeholder="kg" value="${s.weight??''}" oninput="updateSet(${exIdx},${sIdx},'weight',this.value)"/>
        <button class="set-del" onclick="delSet(${exIdx},${sIdx})" title="Supprimer la série">✕</button>
      </div>`).join('');
    return `<div class="ex-card">
      <div class="ex-head" onclick="toggleExBody(${exIdx})">
        <div class="ex-ico">${exIcon(ex.icon)}</div>
        <div class="ex-info">
          <div class="ex-name">${esc(ex.name)}</div>
          <div class="ex-grp">${GROUP_LABEL[ex.group]||''}</div>
        </div>
        <div class="ex-summary">${summary}</div>
        <div class="ex-actions">
          <button class="ex-icon-btn" onclick="event.stopPropagation();swapEx(${exIdx})" title="Remplacer">
            <svg viewBox="0 0 24 24"><path d="M3 7h13l-3-3M21 17H8l3 3"/></svg>
          </button>
          <button class="ex-icon-btn del" onclick="event.stopPropagation();delEx(${exIdx})" title="Supprimer">
            <svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>
          </button>
        </div>
      </div>
      <div class="ex-body" id="ex-body-${exIdx}">
        <div class="set-headers"><div></div><div class="set-h">Reps</div><div class="set-h">Poids</div><div></div></div>
        <div class="set-list">${setsHtml}</div>
        <button class="add-set-btn" onclick="addSet(${exIdx})">+ Ajouter une série</button>
      </div>
    </div>`;
  }).join('');

  if(validateWrap) {
    if(w.validated) {
      const when = w.validatedAt ? new Date(w.validatedAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}) : '';
      validateWrap.innerHTML = `<div class="validate-bar done">
        <div class="validate-bar-info">Séance validée${when?`<div class="sub">à ${when}</div>`:''}</div>
        <button class="validate-btn done" onclick="unvalidateWorkout()">Annuler</button>
      </div>`;
    } else {
      validateWrap.innerHTML = `<div class="validate-bar">
        <div class="validate-bar-info">Tu as terminé ta séance ?${w.fromAdmin?'<div class="sub">Ton admin pourra le voir</div>':''}</div>
        <button class="validate-btn" onclick="validateWorkout()">Valider la séance</button>
      </div>`;
    }
  }
}

function toggleExBody(idx) {
  const el = document.getElementById('ex-body-'+idx);
  if(el) el.style.display = el.style.display==='none'?'block':'none';
}
function addSet(exIdx) {
  const w = getCurrentWorkout();
  if(!w.exercises[exIdx].sets) w.exercises[exIdx].sets = [];
  w.exercises[exIdx].sets.push({reps:'', weight:''});
  persistCurrentWorkout();
  renderWorkout();
}
function updateSet(exIdx, sIdx, field, value) {
  const w = getCurrentWorkout();
  if(!w.exercises[exIdx].sets[sIdx]) return;
  w.exercises[exIdx].sets[sIdx][field] = value;
  persistCurrentWorkout();
}
function delSet(exIdx, sIdx) {
  const w = getCurrentWorkout();
  w.exercises[exIdx].sets.splice(sIdx,1);
  persistCurrentWorkout();
  renderWorkout();
}
function delEx(exIdx) {
  const w = getCurrentWorkout();
  w.exercises.splice(exIdx,1);
  persistCurrentWorkout();
  renderWorkout();
}
function swapEx(exIdx) {
  swapTargetIdx = exIdx;
  openExModal('user');
}
async function validateWorkout() {
  const w = getCurrentWorkout();
  if(!w.exercises || w.exercises.length===0) { toast('Aucun exercice à valider'); return; }
  w.validated = true;
  w.validatedAt = new Date().toISOString();
  workouts[currentWorkoutDate] = w;
  try {
    await api.upsertWorkout(currentUser.id, currentWorkoutDate, w);
    if(w.fromAdmin && w.sessionId) {
      await api.markSessionValidated(w.sessionId, true);
      const s = userSessions.find(x=>x.id===w.sessionId);
      if(s) { s.validated = true; s.validatedAt = w.validatedAt; }
    }
    renderWorkout();
    toast('Séance validée 💪');
  } catch(err) { console.error(err); toast('Erreur de sauvegarde'); }
}
async function unvalidateWorkout() {
  const w = getCurrentWorkout();
  w.validated = false;
  w.validatedAt = null;
  try {
    await api.upsertWorkout(currentUser.id, currentWorkoutDate, w);
    if(w.fromAdmin && w.sessionId) {
      await api.markSessionValidated(w.sessionId, false);
      const s = userSessions.find(x=>x.id===w.sessionId);
      if(s) { s.validated = false; s.validatedAt = null; }
    }
    renderWorkout();
  } catch(err) { console.error(err); toast('Erreur'); }
}

// ════════════════════════════════════════════════════════════
//  MODAL EXERCISES
// ════════════════════════════════════════════════════════════
function openExModal(mode='user') {
  exModalMode = mode;
  exModalGroup = 'all';
  document.getElementById('ex-modal-q').value='';
  renderGroupChips();
  filterExModal();
  document.getElementById('ex-modal').classList.add('on');
}
function closeExModal(e) {
  if(!e || e.target===document.getElementById('ex-modal')) {
    document.getElementById('ex-modal').classList.remove('on');
    swapTargetIdx = null;
  }
}
function renderGroupChips() {
  document.getElementById('ex-grp-filters').innerHTML = GROUPS.map(g=>
    `<div class="grp-chip${exModalGroup===g.id?' on':''}" onclick="setExGroup('${g.id}')">${g.label}</div>`
  ).join('');
}
function setExGroup(g) { exModalGroup=g; renderGroupChips(); filterExModal(); }
function filterExModal() {
  const q = (document.getElementById('ex-modal-q').value||'').toLowerCase().trim();
  const list = EX_DB.filter(e=>{
    if(exModalGroup!=='all' && e.group!==exModalGroup) return false;
    if(q && !e.name.toLowerCase().includes(q)) return false;
    return true;
  });
  document.getElementById('ex-modal-list').innerHTML = list.length
    ? list.map(e=>`<div class="ex-opt" onclick="pickEx('${e.id}')">
        <div class="ex-opt-ico">${exIcon(e.icon)}</div>
        <div class="ex-opt-info">
          <div class="ex-opt-n">${esc(e.name)}</div>
          <div class="ex-opt-g">${GROUP_LABEL[e.group]||''}</div>
        </div>
      </div>`).join('')
    : '<div style="padding:18px 8px;font-size:13px;color:var(--hint);text-align:center">Aucun exercice trouvé</div>';
}
function pickEx(id) {
  if(exModalMode==='admin') {
    adminAddExToSession(id);
    document.getElementById('ex-modal').classList.remove('on');
    return;
  }
  if(swapTargetIdx !== null) {
    const w = getCurrentWorkout();
    w.exercises[swapTargetIdx].exId = id;
    swapTargetIdx = null;
    persistCurrentWorkout();
    renderWorkout();
    document.getElementById('ex-modal').classList.remove('on');
    toast('Exercice remplacé');
    return;
  }
  const w = getCurrentWorkout();
  w.exercises.push({exId:id, sets:[{reps:'',weight:''},{reps:'',weight:''},{reps:'',weight:''}]});
  persistCurrentWorkout();
  renderWorkout();
  document.getElementById('ex-modal').classList.remove('on');
  const ex = getEx(id);
  toast(`${ex?.name||''} ajouté`);
}

// ════════════════════════════════════════════════════════════
//  CALENDAR
// ════════════════════════════════════════════════════════════
const MNAMES=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const MSHORT=['jan','fév','mar','avr','mai','jun','jul','aoû','sep','oct','nov','déc'];

function renderCal() {
  document.getElementById('cal-label').textContent = MNAMES[calM]+' '+calY;
  document.getElementById('cal-hdrs').innerHTML = ['L','M','M','J','V','S','D'].map(d=>`<div class="cal-dh">${d}</div>`).join('');
  const first=new Date(calY,calM,1);
  let dow=first.getDay()-1; if(dow<0) dow=6;
  const dim=new Date(calY,calM+1,0).getDate();
  const prev=new Date(calY,calM,0).getDate();
  let html='';
  const tk = todayKey();
  const td = new Date();
  for(let i=0;i<dow;i++) html+=`<div class="cal-d other"><div class="cal-dn">${prev-dow+1+i}</div><div class="cal-dot"></div></div>`;
  for(let d=1;d<=dim;d++){
    const key = `${calY}-${calM}-${d}`;
    const isT = calY===td.getFullYear() && calM===td.getMonth() && d===td.getDate();
    const isSel = selDay===d && !isT;
    const hasNut = !!hist[key];
    const w = workouts[key];
    const hasFutureSes = userSessions.some(s=>s.dateKey===key && s.userId===currentUser.id);
    const hasTrain = (w && ((w.exercises||[]).length>0 || w.fromAdmin)) || hasFutureSes;
    let cls='cal-d'+(isT?' today':'')+(isSel?' sel':'')+(hasNut&&!isT?' has-d':'');
    const dotsHtml = (hasNut||hasTrain)
      ? `<div class="cal-dots">${hasNut?'<div class="cal-dot" style="background:var(--green-mid)"></div>':''}${hasTrain?'<div class="cal-dot train"></div>':''}</div>`
      : '<div class="cal-dot"></div>';
    html+=`<div class="${cls}" onclick="selD(${d})"><div class="cal-dn">${d}</div>${dotsHtml}</div>`;
  }
  const extra=(dow+dim)%7===0?0:7-(dow+dim)%7;
  for(let i=1;i<=extra;i++) html+=`<div class="cal-d other"><div class="cal-dn">${i}</div><div class="cal-dot"></div></div>`;
  document.getElementById('cal-grid').innerHTML=html;
  renderRecap();
}
function selD(d){ selDay=d; renderCal(); }
function prevM(){ calM--; if(calM<0){calM=11;calY--;} selDay=null; renderCal(); }
function nextM(){ calM++; if(calM>11){calM=0;calY++;} selDay=null; renderCal(); }

function renderRecap() {
  const wrap=document.getElementById('day-recap');
  if(!selDay){ wrap.innerHTML=''; return; }
  const key=`${calY}-${calM}-${selDay}`;
  const data=hist[key];
  const w = workouts[key];
  const hasW = w && ((w.exercises||[]).length>0 || w.fromAdmin);
  const futureSes = userSessions.find(s=>s.dateKey===key && s.userId===currentUser.id);
  const showFuturePreview = futureSes && !hasW;
  let html = '';
  if(data) {
    const pct=Math.min(data.k/(goals.k||2000)*100,100);
    const stepsStr=data.steps?`<span class="pill green">${data.steps.toLocaleString('fr-FR')} pas</span>`:'';
    html += `<div class="recap">
      <div class="recap-top"><span class="recap-date">${selDay} ${MSHORT[calM]}</span><span class="recap-k">${data.k} kcal</span></div>
      <div class="recap-prog"><div class="recap-pf" style="width:${pct}%"></div></div>
      <div class="recap-pills">
        <span class="pill">P ${data.p}g</span><span class="pill">G ${data.c}g</span><span class="pill">L ${data.f}g</span>${stepsStr}
      </div>
    </div>`;
  }
  if(hasW) {
    const items = (w.exercises||[]).map(wex=>{
      const ex = getEx(wex.exId); if(!ex) return '';
      const sets = (wex.sets||[]).filter(s=>s.reps);
      const summary = sets.length
        ? sets.map(s=>`${s.reps}${s.weight?'×'+s.weight+'kg':''}`).join(' · ')
        : 'à remplir';
      return `<div class="workout-recap-item"><span class="n">${esc(ex.name)}</span><span class="v">${esc(summary)}</span></div>`;
    }).join('');
    const validatedTag = w.validated ? ' <span style="color:var(--green);font-weight:600">✓</span>' : '';
    html += `<div class="workout-recap">
      <div class="workout-recap-h">Séance${w.fromAdmin?' (recommandée par '+esc(w.coachName||'Admin')+')':''}${validatedTag}</div>
      <div class="workout-recap-list">${items||'<div class="no-data">Aucun exercice</div>'}</div>
    </div>`;
  }
  if(showFuturePreview) {
    const items = (futureSes.exercises||[]).map(item=>{
      const ex = getEx(item.exId); if(!ex) return '';
      return `<div class="workout-recap-item"><span class="n">${esc(ex.name)}</span><span class="v">${esc(GROUP_LABEL[ex.group]||'')}</span></div>`;
    }).join('');
    const msg = futureSes.message
      ? `<div style="margin-top:10px;padding:10px 12px;background:var(--green-bg);border-radius:8px;font-size:11px;color:var(--text);line-height:1.5;white-space:pre-wrap">«${esc(futureSes.message)}»</div>`
      : '';
    html += `<div class="workout-recap" style="border-style:dashed">
      <div class="workout-recap-h">Séance prévue${futureSes.fromName?' par '+esc(futureSes.fromName):''}</div>
      <div class="workout-recap-list">${items||'<div class="no-data">Aucun exercice</div>'}</div>
      ${msg}
    </div>`;
  }
  if(!data && !hasW && !showFuturePreview) {
    html = `<div class="recap"><div class="no-data">Aucune donnée pour ce jour</div></div>`;
  }
  wrap.innerHTML = html;
}

// ════════════════════════════════════════════════════════════
//  DB / FOODS (admin only)
// ════════════════════════════════════════════════════════════
function renderDB(q='') {
  const f=DB.filter(x=>x.name.toLowerCase().includes(q.toLowerCase()));
  document.getElementById('db-list-wrap').innerHTML = f.length
    ? f.slice(0, 300).map(x=>`<div class="db-row">
        <div><div class="db-name">${esc(x.name)}</div><div class="db-mac">P:${x.p} · G:${x.c} · L:${x.f} /100g</div></div>
        <span class="db-k">${x.kcal}</span>
      </div>`).join('')
    : '<div style="padding:20px;font-size:13px;color:var(--hint);text-align:center">Aucun aliment trouvé</div>';
}
function filterDB(q) { renderDB(q); }
function toggleForm() {
  const w=document.getElementById('new-form-wrap');
  w.style.display=w.style.display==='none'?'block':'none';
}
async function saveFood() {
  if(!isAdmin()){ toast('Réservé à l’administrateur'); return; }
  const name=document.getElementById('nf-n').value.trim();
  const kcal=parseFloat(document.getElementById('nf-k').value);
  if(!name||isNaN(kcal)){ toast('Nom et kcal obligatoires'); return; }
  try {
    const food = await api.addFood({
      name, kcal,
      p: parseFloat(document.getElementById('nf-p').value)||0,
      c: parseFloat(document.getElementById('nf-c').value)||0,
      f: parseFloat(document.getElementById('nf-f').value)||0,
    });
    DB.push(food);
    DB.sort((a,b)=>a.name.localeCompare(b.name));
    ['nf-n','nf-k','nf-p','nf-c','nf-f'].forEach(id=>document.getElementById(id).value='');
    document.getElementById('new-form-wrap').style.display='none';
    renderDB(document.getElementById('db-q').value||'');
    toast('Aliment enregistré');
  } catch(err) { console.error(err); toast('Erreur enregistrement'); }
}

// ════════════════════════════════════════════════════════════
//  GOALS (user side)
// ════════════════════════════════════════════════════════════
function loadGoalsForm() {
  document.getElementById('g-k').value=goals.k;
  document.getElementById('g-p').value=goals.p;
  document.getElementById('g-c').value=goals.c;
  document.getElementById('g-f').value=goals.f;
  document.getElementById('g-steps').value=goals.steps||10000;
  const locked = goals.lockedByAdmin && !isAdmin();
  ['g-k','g-p','g-c','g-f','g-steps'].forEach(id=>{
    const el=document.getElementById(id); if(el) el.disabled = locked;
  });
  document.getElementById('goals-save-btn').style.display = locked ? 'none' : '';
  document.getElementById('goals-locked-info').style.display = locked ? 'flex' : 'none';
}
async function saveGoals() {
  if(goals.lockedByAdmin && !isAdmin()) { toast('Objectifs verrouillés'); return; }
  const newGoals = {
    k:    parseInt(document.getElementById('g-k').value)||2000,
    p:    parseInt(document.getElementById('g-p').value)||150,
    c:    parseInt(document.getElementById('g-c').value)||220,
    f:    parseInt(document.getElementById('g-f').value)||65,
    steps:parseInt(document.getElementById('g-steps').value)||10000,
  };
  try {
    await api.upsertGoals(currentUser.id, newGoals);
    goals = { ...newGoals, lockedByAdmin: goals.lockedByAdmin, lockedAt: goals.lockedAt };
    updateJournal();
    toast('Objectifs enregistrés');
  } catch(err) { console.error(err); toast('Erreur'); }
}

// ════════════════════════════════════════════════════════════
//  PROFILE PANEL
// ════════════════════════════════════════════════════════════
function openProfile() {
  const t=totals();
  document.getElementById('pp-avatar').textContent=(currentUser?.display_name||'?')[0].toUpperCase();
  document.getElementById('pp-name').textContent=currentUser?.display_name||'';
  document.getElementById('pp-email').textContent='@'+(currentUser?.username||'');
  document.getElementById('pp-kcal').textContent=t.k+' kcal';
  document.getElementById('pp-days').textContent=Object.keys(hist).length;
  document.getElementById('pp-foods').textContent=DB.length;
  document.getElementById('profile-panel').classList.add('open');
}
function closeProfile(){ document.getElementById('profile-panel').classList.remove('open'); }

// ════════════════════════════════════════════════════════════
//  ADMIN — USERS
// ════════════════════════════════════════════════════════════
let allUsersCache = [];

async function openAdminPanel() {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  await renderAdminUsers();
  document.getElementById('admin-panel').classList.add('open');
}
function closeAdminPanel(){ document.getElementById('admin-panel').classList.remove('open'); }

async function renderAdminUsers() {
  try { allUsersCache = await api.getAllProfiles(); }
  catch(err) { console.error(err); toast('Erreur chargement comptes'); return; }
  const list = allUsersCache.slice().sort((a,b)=>(new Date(a.created_at))-(new Date(b.created_at)));
  const wrap = document.getElementById('user-list');
  if(list.length===0) {
    wrap.innerHTML='<div style="padding:20px;font-size:13px;color:var(--hint);text-align:center">Aucun compte</div>';
    return;
  }
  wrap.innerHTML = list.map(u=>{
    const isMe   = u.id===currentUser?.id;
    const isAdm  = u.role==='admin';
    const isDis  = !!u.disabled;
    const badge  = isAdm ? '<span class="admin-badge">Admin</span>' : '';
    const disTag = isDis ? '<span class="disabled-tag">Désactivé</span>' : '';
    const meta   = `@${esc(u.username||'')}${u.created_at?' · créé le '+new Date(u.created_at).toLocaleDateString('fr-FR'):''}`;
    let actions;
    if(isMe) actions = `<button class="user-del" disabled title="Tu ne peux pas te supprimer toi-même">Vous</button>`;
    else if(isAdm) actions = `<button class="user-del" onclick="adminDeleteUser('${u.id}')">Supprimer</button>`;
    else {
      const toggleBtn = isDis
        ? `<button class="user-toggle disabled-state" onclick="adminToggleDisableUser('${u.id}', false)">Réactiver</button>`
        : `<button class="user-toggle" onclick="adminToggleDisableUser('${u.id}', true)">Désactiver</button>`;
      actions = `<div class="user-actions">${toggleBtn}<button class="user-del" onclick="adminDeleteUser('${u.id}')">Supprimer</button></div>`;
    }
    return `<div class="user-row${isDis?' is-disabled':''}">
      <div class="user-info">
        <div class="user-name">${esc(u.display_name||u.username)}${badge}${disTag}</div>
        <div class="user-meta">${meta}</div>
      </div>
      ${actions}
    </div>`;
  }).join('');
}

async function adminToggleDisableUser(id, disabled) {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  if(id===currentUser?.id){ toast('Action impossible'); return; }
  try {
    await api.updateProfile(id, { disabled });
    await renderAdminUsers();
    toast(disabled ? 'Compte désactivé' : 'Compte réactivé');
  } catch(err) { console.error(err); toast('Erreur'); }
}

async function adminCreateUser() {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  const username = document.getElementById('adm-user').value.trim().toLowerCase();
  const name     = document.getElementById('adm-name').value.trim();
  const pw       = document.getElementById('adm-pw').value;
  if(!username || !name) { toast('Pseudo et prénom requis'); return; }
  if(pw.length < 8) { toast('Mot de passe : 8 caractères min.'); return; }
  if(!/^[a-z0-9_]+$/.test(username)) { toast('Pseudo : minuscules, chiffres et _ uniquement'); return; }
  try {
    await api.createUser(username, name, pw);
    document.getElementById('adm-user').value='';
    document.getElementById('adm-name').value='';
    document.getElementById('adm-pw').value='';
    await renderAdminUsers();
    toast(`Compte "${username}" créé`);
  } catch(err) {
    console.error(err);
    const msg = err?.message || '';
    if(msg.includes('already')) toast('Pseudo déjà utilisé');
    else if(msg.includes('Function not found') || msg.includes('404')) toast('Edge Function admin-create-user à déployer');
    else toast('Erreur création : '+msg.slice(0,40));
  }
}

async function adminDeleteUser(id) {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  if(id===currentUser?.id) { toast('Impossible'); return; }
  const u = allUsersCache.find(x=>x.id===id);
  if(!confirm(`Supprimer le compte "${u?.username||id}" ?\nToutes ses données seront effacées.`)) return;
  try {
    // Profile cascade-deletes goals/workouts/sessions/archives/history
    await api.deleteProfile(id);
    await renderAdminUsers();
    toast('Compte supprimé');
  } catch(err) { console.error(err); toast('Erreur suppression'); }
}

// ════════════════════════════════════════════════════════════
//  ADMIN — SESSIONS
// ════════════════════════════════════════════════════════════
async function openSessionsPanel() {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  adminDraftExercises = [];
  document.getElementById('ses-msg').value = '';
  const t = new Date();
  document.getElementById('ses-date').value = `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;
  await populateUserSelect();
  renderDraftExercises();
  await renderAssignedSessions();
  document.getElementById('sessions-panel').classList.add('open');
}
function closeSessionsPanel(){ document.getElementById('sessions-panel').classList.remove('open'); }

async function populateUserSelect() {
  if(allUsersCache.length===0) {
    try { allUsersCache = await api.getAllProfiles(); } catch(err) { console.error(err); }
  }
  const users = allUsersCache.filter(u=>u.role!=='admin')
    .sort((a,b)=>(a.display_name||'').localeCompare(b.display_name||''));
  const sel = document.getElementById('ses-user');
  sel.innerHTML = users.length===0
    ? '<option value="">Aucun utilisateur</option>'
    : users.map(u=>`<option value="${u.id}">${esc(u.display_name||u.username)} (@${esc(u.username)})</option>`).join('');
}

function adminAddExToSession(id) {
  if(adminDraftExercises.find(e=>e.exId===id)) { toast('Déjà ajouté'); return; }
  adminDraftExercises.push({exId:id});
  renderDraftExercises();
}
function adminRemoveDraftEx(idx) {
  adminDraftExercises.splice(idx,1);
  renderDraftExercises();
}
function renderDraftExercises() {
  const wrap = document.getElementById('ses-ex-list');
  if(adminDraftExercises.length===0) {
    wrap.innerHTML = '<div class="adm-ex-empty">Aucun exercice ajouté</div>';
    return;
  }
  wrap.innerHTML = adminDraftExercises.map((e,i)=>{
    const ex = getEx(e.exId); if(!ex) return '';
    return `<div class="adm-ex-item">
      <div><span class="n">${esc(ex.name)}</span><span class="g">— ${GROUP_LABEL[ex.group]||''}</span></div>
      <button class="adm-ex-rm" onclick="adminRemoveDraftEx(${i})">✕</button>
    </div>`;
  }).join('');
}

async function adminAssignSession() {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  const userId = document.getElementById('ses-user').value;
  const date   = document.getElementById('ses-date').value;
  const msg    = document.getElementById('ses-msg').value.trim();
  if(!userId) { toast('Choisis un utilisateur'); return; }
  if(!date)   { toast('Choisis une date'); return; }
  if(adminDraftExercises.length===0) { toast('Ajoute au moins un exercice'); return; }
  const dateKey = isoToDateKey(date);
  try {
    await api.assignSession(userId, dateKey, msg, adminDraftExercises, currentUser.id, currentUser.display_name||currentUser.username);
    // Refresh sessions cache
    userSessions = await api.getAllAssignedSessions();
    adminDraftExercises = [];
    document.getElementById('ses-msg').value = '';
    renderDraftExercises();
    await renderAssignedSessions();
    toast('Séance assignée');
  } catch(err) { console.error(err); toast('Erreur d\'assignation'); }
}

async function renderAssignedSessions() {
  let allSessions;
  try { allSessions = await api.getAllAssignedSessions(); }
  catch(err) { console.error(err); return; }
  userSessions = allSessions; // refresh cache

  if(allUsersCache.length===0) {
    try { allUsersCache = await api.getAllProfiles(); } catch(err) {}
  }
  const usersMap = {};
  allUsersCache.forEach(u => usersMap[u.id] = u);

  // Group by user_id
  const byUser = {};
  allSessions.forEach(s => {
    if(!byUser[s.userId]) byUser[s.userId] = [];
    byUser[s.userId].push(s);
  });

  const wrap = document.getElementById('assigned-list');
  const userIds = Object.keys(byUser);
  if(userIds.length===0) {
    wrap.innerHTML = '<div style="padding:18px;font-size:12px;color:var(--hint);text-align:center;border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface)">Aucune séance assignée</div>';
    return;
  }
  userIds.sort((a,b)=>{
    const na = usersMap[a]?.display_name || usersMap[a]?.username || '';
    const nb = usersMap[b]?.display_name || usersMap[b]?.username || '';
    return na.localeCompare(nb);
  });

  wrap.innerHTML = userIds.map(uid=>{
    const u = usersMap[uid] || {display_name:'(supprimé)'};
    const list = byUser[uid].slice().sort((a,b)=>(new Date(b.createdAt))-(new Date(a.createdAt)));
    const validatedCount = list.filter(s=>s.validated).length;
    const rows = list.map(s=>{
      const exNames = (s.exercises||[]).slice(0,3).map(e=>{
        const ex = getEx(e.exId); return ex?ex.name:'';
      }).filter(Boolean).join(', ');
      const more = (s.exercises||[]).length>3 ? ` +${(s.exercises||[]).length-3}` : '';
      const dateFmt = new Date(s.dateISO).toLocaleDateString('fr-FR',{day:'numeric',month:'short'});
      const validatedTime = s.validated && s.validatedAt
        ? new Date(s.validatedAt).toLocaleDateString('fr-FR',{day:'numeric',month:'short'}) : '';
      return `<div class="assigned-row${s.validated?' validated':''}">
        <div class="assigned-info">
          <div class="assigned-target">${dateFmt}</div>
          <div class="assigned-meta">${esc(exNames)}${more}</div>
          ${s.validated?`<div class="assigned-validated-mark">Validée${validatedTime?' le '+validatedTime:''}</div>`:''}
        </div>
        <div class="assigned-actions">
          <button class="user-toggle" onclick="adminShowSessionDetails('${s.id}')">Détails</button>
          <button class="user-toggle" onclick="adminArchiveSession('${s.id}')">Archiver</button>
          <button class="user-del" onclick="adminUnassignSession('${s.id}')">Retirer</button>
        </div>
      </div>`;
    }).join('');
    return `<div class="assigned-user-block">
      <div class="assigned-user-h">
        <span class="assigned-user-name">${esc(u.display_name||u.username)}</span>
        <span class="assigned-user-count">${list.length} séance${list.length>1?'s':''}${validatedCount?' · '+validatedCount+' ✓':''}</span>
      </div>
      ${rows}
    </div>`;
  }).join('');
}

async function adminUnassignSession(sesId) {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  try {
    await api.unassignSession(sesId);
    await renderAssignedSessions();
    toast('Séance retirée');
  } catch(err) { console.error(err); toast('Erreur'); }
}

async function adminShowSessionDetails(sesId) {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  const ses = userSessions.find(s=>s.id===sesId);
  if(!ses) { toast('Séance introuvable'); return; }
  const u = allUsersCache.find(x=>x.id===ses.userId) || {display_name:'(supprimé)'};
  const dateFmt = new Date(ses.dateISO).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
  document.getElementById('details-title').textContent = u.display_name||u.username;
  let metaTxt = `Séance du ${dateFmt}`;
  if(ses.validated) {
    const t = ses.validatedAt ? new Date(ses.validatedAt).toLocaleDateString('fr-FR',{day:'numeric',month:'short'}) : '';
    metaTxt += ` · Validée${t?' le '+t:''}`;
  } else metaTxt += ' · En attente de validation';
  document.getElementById('details-meta').textContent = metaTxt;

  // Try to fetch user's actual workout for this session
  let userWorkout = null;
  try {
    const userWorkoutsMap = await api.getWorkouts(ses.userId);
    userWorkout = Object.values(userWorkoutsMap).find(w => w.sessionId === sesId);
  } catch(err) { console.error(err); }

  let html = '';
  if(ses.message) html += `<div class="det-coach"><div class="det-coach-l">Message envoyé</div>${esc(ses.message)}</div>`;
  const exList = userWorkout?.exercises || ses.exercises || [];
  if(!exList.length) html += '<div class="det-empty">Aucun exercice</div>';
  else html += exList.map(item=>{
    const ex = getEx(item.exId); if(!ex) return '';
    const setsArr = item.sets || [];
    const setsHtml = setsArr.length
      ? setsArr.map((s,i)=>{
          const reps = s.reps !== '' && s.reps != null ? s.reps : null;
          const wt   = s.weight !== '' && s.weight != null ? s.weight : null;
          const empty = reps===null && wt===null;
          return `<div class="det-set${empty?' empty':''}">
            <span class="num">#${i+1}</span>
            <span class="reps">${reps!==null?reps+' reps':'—'}</span>
            <span class="wt">${wt!==null?wt+' kg':'—'}</span>
          </div>`;
        }).join('')
      : '<div class="det-empty">Aucune série</div>';
    return `<div class="det-ex">
      <div class="det-ex-h">
        <div class="det-ex-ico">${exIcon(ex.icon)}</div>
        <div class="det-ex-n">${esc(ex.name)}</div>
        <div class="det-ex-g">${GROUP_LABEL[ex.group]||''}</div>
      </div>
      <div class="det-sets">${setsHtml}</div>
    </div>`;
  }).join('');
  document.getElementById('details-content').innerHTML = html;
  document.getElementById('details-modal').classList.add('on');
}
function closeDetailsModal(e) {
  if(!e || e.target===document.getElementById('details-modal'))
    document.getElementById('details-modal').classList.remove('on');
}

async function adminArchiveSession(sesId) {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  const ses = userSessions.find(s=>s.id===sesId);
  if(!ses) return;
  try {
    let userWorkout = null;
    try {
      const userWorkoutsMap = await api.getWorkouts(ses.userId);
      userWorkout = Object.values(userWorkoutsMap).find(w => w.sessionId === sesId);
    } catch(err) {}
    await api.archiveSession(ses, userWorkout);
    await renderAssignedSessions();
    toast('Séance archivée');
  } catch(err) { console.error(err); toast('Erreur archivage'); }
}

// ════════════════════════════════════════════════════════════
//  ADMIN — ARCHIVES
// ════════════════════════════════════════════════════════════
let archivesCache = [];

async function openArchivesPanel() {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  archiveFilterUserId = null;
  await renderArchives();
  document.getElementById('archives-panel').classList.add('open');
}
function closeArchivesPanel(){ document.getElementById('archives-panel').classList.remove('open'); }
function setArchiveFilter(uid) { archiveFilterUserId = uid; renderArchives(); }

async function renderArchives() {
  try { archivesCache = await api.getAllArchives(); }
  catch(err) { console.error(err); toast('Erreur archives'); return; }
  if(allUsersCache.length===0) {
    try { allUsersCache = await api.getAllProfiles(); } catch(err) {}
  }
  const usersMap = {};
  allUsersCache.forEach(u => usersMap[u.id] = u);

  const byUser = {};
  archivesCache.forEach(a => {
    if(!byUser[a.userId]) byUser[a.userId] = [];
    byUser[a.userId].push(a);
  });

  const userIds = Object.keys(byUser).sort((a,b)=>{
    const na = usersMap[a]?.display_name || usersMap[a]?.username || '';
    const nb = usersMap[b]?.display_name || usersMap[b]?.username || '';
    return na.localeCompare(nb);
  });

  const filterEl = document.getElementById('archive-filter');
  filterEl.innerHTML = userIds.length===0 ? '' :
    `<div class="grp-chip${archiveFilterUserId===null?' on':''}" onclick="setArchiveFilter(null)">Tous</div>` +
    userIds.map(uid => {
      const u = usersMap[uid] || {display_name:'(supprimé)'};
      return `<div class="grp-chip${archiveFilterUserId===uid?' on':''}" onclick="setArchiveFilter('${uid}')">${esc(u.display_name||u.username)} (${byUser[uid].length})</div>`;
    }).join('');

  const wrap = document.getElementById('archives-list');
  if(userIds.length === 0) {
    wrap.innerHTML = '<div style="padding:18px;font-size:12px;color:var(--hint);text-align:center;border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface)">Aucune archive</div>';
    return;
  }
  const filteredUids = archiveFilterUserId ? [archiveFilterUserId] : userIds;
  wrap.innerHTML = filteredUids.map(uid => {
    const u = usersMap[uid] || {display_name:'(supprimé)'};
    const list = byUser[uid].slice().sort((a,b)=>(new Date(b.archivedAt))-(new Date(a.archivedAt)));
    if(list.length === 0) return '';
    const rows = list.map(s => {
      const exNames = (s.exercises||[]).slice(0,3).map(e=>{
        const ex = getEx(e.exId); return ex?ex.name:'';
      }).filter(Boolean).join(', ');
      const more = (s.exercises||[]).length>3 ? ` +${(s.exercises||[]).length-3}` : '';
      const dateFmt = new Date(s.dateISO).toLocaleDateString('fr-FR',{day:'numeric',month:'short'});
      const arcDate = s.archivedAt ? new Date(s.archivedAt).toLocaleDateString('fr-FR',{day:'numeric',month:'short'}) : '';
      const validatedTag = s.validated
        ? '<span class="archived-tag green">Validée</span>'
        : '<span class="archived-tag">Non validée</span>';
      return `<div class="assigned-row${s.validated?' validated':''}">
        <div class="assigned-info">
          <div class="assigned-target">${dateFmt}${validatedTag}</div>
          <div class="assigned-meta">${esc(exNames)}${more}</div>
          ${arcDate?`<div class="assigned-validated-mark" style="color:var(--hint)">Archivée le ${arcDate}</div>`:''}
        </div>
        <div class="assigned-actions">
          <button class="user-toggle" onclick="adminShowArchiveDetails('${s.id}')">Détails</button>
          <button class="user-del" onclick="adminDeleteArchive('${s.id}')">Supprimer</button>
        </div>
      </div>`;
    }).join('');
    return `<div class="assigned-user-block">
      <div class="assigned-user-h">
        <span class="assigned-user-name">${esc(u.display_name||u.username)}</span>
        <span class="assigned-user-count">${list.length} archive${list.length>1?'s':''}</span>
      </div>
      ${rows}
    </div>`;
  }).join('');
}

function adminShowArchiveDetails(archId) {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  const arc = archivesCache.find(a=>a.id===archId);
  if(!arc) return;
  const u = allUsersCache.find(x=>x.id===arc.userId) || {display_name:'(supprimé)'};
  const dateFmt = new Date(arc.dateISO).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
  document.getElementById('details-title').textContent = u.display_name||u.username;
  let metaTxt = `Séance du ${dateFmt} · Archivée`;
  if(arc.validated) {
    const t = arc.validatedAt ? new Date(arc.validatedAt).toLocaleDateString('fr-FR',{day:'numeric',month:'short'}) : '';
    metaTxt += ` · Validée${t?' le '+t:''}`;
  }
  document.getElementById('details-meta').textContent = metaTxt;
  let html = '';
  if(arc.message) html += `<div class="det-coach"><div class="det-coach-l">Message envoyé</div>${esc(arc.message)}</div>`;
  const exList = arc.userWorkout?.exercises || arc.exercises || [];
  if(!exList.length) html += '<div class="det-empty">Aucun exercice</div>';
  else html += exList.map(item=>{
    const ex = getEx(item.exId); if(!ex) return '';
    const setsArr = item.sets || [];
    const setsHtml = setsArr.length
      ? setsArr.map((s,i)=>{
          const reps = s.reps !== '' && s.reps != null ? s.reps : null;
          const wt   = s.weight !== '' && s.weight != null ? s.weight : null;
          const empty = reps===null && wt===null;
          return `<div class="det-set${empty?' empty':''}">
            <span class="num">#${i+1}</span>
            <span class="reps">${reps!==null?reps+' reps':'—'}</span>
            <span class="wt">${wt!==null?wt+' kg':'—'}</span>
          </div>`;
        }).join('')
      : '<div class="det-empty">Aucune série</div>';
    return `<div class="det-ex">
      <div class="det-ex-h">
        <div class="det-ex-ico">${exIcon(ex.icon)}</div>
        <div class="det-ex-n">${esc(ex.name)}</div>
        <div class="det-ex-g">${GROUP_LABEL[ex.group]||''}</div>
      </div>
      <div class="det-sets">${setsHtml}</div>
    </div>`;
  }).join('');
  document.getElementById('details-content').innerHTML = html;
  document.getElementById('details-modal').classList.add('on');
}

async function adminDeleteArchive(archId) {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  if(!confirm('Supprimer définitivement cette archive ?')) return;
  try {
    await api.deleteArchive(archId);
    await renderArchives();
    toast('Archive supprimée');
  } catch(err) { console.error(err); toast('Erreur'); }
}

// ════════════════════════════════════════════════════════════
//  ADMIN — GOALS
// ════════════════════════════════════════════════════════════
async function openGoalsPanel() {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  await populateGoalsUserSelect();
  await loadUserGoalsToForm();
  document.getElementById('goals-panel').classList.add('open');
}
function closeGoalsPanel(){ document.getElementById('goals-panel').classList.remove('open'); }

async function populateGoalsUserSelect() {
  if(allUsersCache.length===0) {
    try { allUsersCache = await api.getAllProfiles(); } catch(err) {}
  }
  const list = allUsersCache.filter(u=>u.role!=='admin')
    .sort((a,b)=>(a.display_name||'').localeCompare(b.display_name||''));
  const sel = document.getElementById('goals-user');
  if(list.length===0) {
    sel.innerHTML = '<option value="">Aucun utilisateur</option>';
    return;
  }
  // Fetch goals for each to show 🔒 mark
  const goalsList = await Promise.all(list.map(u=>api.getGoals(u.id).catch(()=>null)));
  sel.innerHTML = list.map((u,i)=>{
    const g = goalsList[i];
    const lockTag = g && g.locked_by_admin ? ' 🔒' : '';
    return `<option value="${u.id}">${esc(u.display_name||u.username)} (@${esc(u.username)})${lockTag}</option>`;
  }).join('');
}

async function loadUserGoalsToForm() {
  const uid = document.getElementById('goals-user').value;
  if(!uid) return;
  try {
    const g = await api.getGoals(uid);
    document.getElementById('adm-g-k').value     = g.k     ?? DEFAULT_GOALS.k;
    document.getElementById('adm-g-p').value     = g.p     ?? DEFAULT_GOALS.p;
    document.getElementById('adm-g-c').value     = g.c     ?? DEFAULT_GOALS.c;
    document.getElementById('adm-g-f').value     = g.f     ?? DEFAULT_GOALS.f;
    document.getElementById('adm-g-steps').value = g.steps ?? DEFAULT_GOALS.steps;
  } catch(err) { console.error(err); }
}

async function adminSaveUserGoals() {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  const uid = document.getElementById('goals-user').value;
  if(!uid){ toast('Choisis un utilisateur'); return; }
  const vals = {
    k:     parseInt(document.getElementById('adm-g-k').value)     || DEFAULT_GOALS.k,
    p:     parseInt(document.getElementById('adm-g-p').value)     || DEFAULT_GOALS.p,
    c:     parseInt(document.getElementById('adm-g-c').value)     || DEFAULT_GOALS.c,
    f:     parseInt(document.getElementById('adm-g-f').value)     || DEFAULT_GOALS.f,
    steps: parseInt(document.getElementById('adm-g-steps').value) || DEFAULT_GOALS.steps,
  };
  try {
    await api.lockUserGoals(uid, vals);
    await populateGoalsUserSelect();
    if(currentUser && uid===currentUser.id) {
      goals = { ...vals, lockedByAdmin: true, lockedAt: new Date().toISOString() };
      loadGoalsForm();
      updateJournal();
    }
    toast('Objectifs enregistrés');
  } catch(err) { console.error(err); toast('Erreur'); }
}

async function adminUnlockUserGoals() {
  if(!isAdmin()){ toast('Accès refusé'); return; }
  const uid = document.getElementById('goals-user').value;
  if(!uid){ toast('Choisis un utilisateur'); return; }
  try {
    await api.unlockUserGoals(uid);
    await populateGoalsUserSelect();
    if(currentUser && uid===currentUser.id) {
      goals.lockedByAdmin = false;
      loadGoalsForm();
    }
    toast('Modification autorisée');
  } catch(err) { console.error(err); toast('Erreur'); }
}

// ════════════════════════════════════════════════════════════
//  NAV
// ════════════════════════════════════════════════════════════
function goTab(id, el) {
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('on'));
  document.querySelectorAll('.nt').forEach(n=>n.classList.remove('on'));
  document.getElementById('s-'+id).classList.add('on');
  el.classList.add('on');
  if(id==='train'){ renderWorkout(); }
  if(id==='cal')  { renderCal(); }
  if(id==='ali')  { renderDB(); }
}

// ════════════════════════════════════════════════════════════
//  COACH DIALOG
// ════════════════════════════════════════════════════════════
function maybeShowCoachNotification() {
  if(!currentUser || isAdmin()) return;
  const w = workouts[todayKey()];
  if(!w || !w.fromAdmin || w.validated) return;
  const coachName = w.coachName || 'Ton coach';
  const exCount   = (w.exercises||[]).length;
  let msg = `${coachName} t'a assigné une séance aujourd'hui`;
  if(exCount) msg += ` (${exCount} exercice${exCount>1?'s':''})`;
  msg += '.';
  if(w.coachMsg) msg += `\n\n«${w.coachMsg}»`;
  document.getElementById('coach-dialog-msg').textContent = msg;
  setTimeout(()=>document.getElementById('coach-dialog').classList.add('on'), 350);
}
function closeCoachDialog() { document.getElementById('coach-dialog').classList.remove('on'); }
function closeCoachDialogAndGoTrain() {
  closeCoachDialog();
  goTab('train', document.getElementById('nt-train'));
}

// ════════════════════════════════════════════════════════════
//  BOOT
// ════════════════════════════════════════════════════════════
(async function boot() {
  setupAuthHero();
  try {
    const session = await api.getSession();
    if(session?.user) {
      const profile = await api.getMyProfile();
      if(profile && !profile.disabled) {
        await loginSuccess(profile);
        return;
      }
      await api.signOut();
    }
  } catch(err) { console.error('boot session check:', err); }
  showAuth();
})();

