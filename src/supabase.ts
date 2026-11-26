import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && publishableKey);
export const supabase = supabaseConfigured
  ? createClient(url!, publishableKey!)
  : null;

/** Checks that the browser can reach this Supabase project and read the public tournaments endpoint. */
export async function testSupabaseConnection(): Promise<void> {
  if (!supabase) throw new Error("Supabase environment variables are missing.");
  const { error } = await supabase.from("tournaments").select("id").limit(1);
  if (error) throw error;
}
