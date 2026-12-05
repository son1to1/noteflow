(() => {
  try {
    const saved = JSON.parse(localStorage.getItem('noteflow_cloud_config') || '{}');
    window.NOTEFLOW_CONFIG = {
      SUPABASE_URL: saved.SUPABASE_URL || '',
      SUPABASE_ANON_KEY: saved.SUPABASE_ANON_KEY || '',
      VAPID_PUBLIC_KEY: saved.VAPID_PUBLIC_KEY || ''
    };
  } catch (e) {
    window.NOTEFLOW_CONFIG = { SUPABASE_URL: '', SUPABASE_ANON_KEY: '', VAPID_PUBLIC_KEY: '' };
  }
})();
