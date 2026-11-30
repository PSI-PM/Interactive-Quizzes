// Paste your two Supabase values here (Project Settings > API). Both are safe to publish:
// the database is locked down and only the psil_* functions are reachable with this key.
window.PSI_CONFIG = {
  SUPABASE_URL: 'https://hgbwkcbnmxvuhjcccolr.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_ruigIlEcUHLLxhVqmDVHxw_eTDtJ4T5',

  // Microsoft sign-in for the PowerPoint ribbon pane. These are the same app registration and SharePoint
  // site the PSI PM Hub uses (none of them are secrets; the Hub publishes them the same way).
  MS: {
    clientId: 'ab30f561-3b18-458d-bc42-c2037ddedcb9',
    tenantId: '9e7b19f7-23f2-4301-8ee2-937876784648',
    siteHostname: 'psiprojectmanagement.sharepoint.com',
    siteId: '35ccb356-7bb5-483b-a0ef-707ff1c43154',
    coursesListId: '1d435e7e-f510-4a96-b20f-2ba9b1b3babe',
    scopes: ['Sites.ReadWrite.All', 'User.Read']
  }
};
