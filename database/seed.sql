-- ORBITAL ARC — Seed Defaults for Standalone Database Deployments

INSERT OR IGNORE INTO alert_preferences (
  profile_id,
  schedule_changes,
  delays_and_scrubs,
  countdown_milestones,
  new_missions,
  launch_confirmations,
  sound_enabled,
  browser_notifications,
  updated_at_utc
) VALUES (
  'default',
  1,
  1,
  1,
  1,
  1,
  0,
  0,
  CURRENT_TIMESTAMP
);
