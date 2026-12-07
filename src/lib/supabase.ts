import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://ycdgbuoatwrthhqovtco.supabase.co';
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InljZGdidW9hdHdydGhocW92dGNvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUyNTM4OTMsImV4cCI6MjEwMDgyOTg5M30.73A67AfQsKhdzIaMe0RwoCEoNjB49ajOenW0eR-4n-I';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
