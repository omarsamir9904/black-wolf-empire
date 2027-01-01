import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://ndddghyklrkiopssdhav.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_6irUbQN-XZd_gt8ZgNjwPw_4wnTgp8S";

export const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export async function fetchSave(userId) {
  const { data, error } = await sb
    .from("game_saves")
    .select("state_json, heat_score")
    .eq("user_id", userId)
    .eq("slot_name", "autosave")
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function persistSave(userId, state, heat) {
  const { error } = await sb
    .from("game_saves")
    .upsert(
      {
        user_id: userId,
        slot_name: "autosave",
        state_json: state,
        heat_score: heat,
        updated_at: new Date().toISOString()
      },
      { onConflict: "user_id,slot_name" }
    );
  if (error) throw error;
}
