// Quem entra no painel. Espelha a tabela public.allowed_emails (RLS) — mude os dois juntos.
export const ALLOWED_EMAILS = ["erick@4-aii.com", "erickgesserschaeffer1403@gmail.com"];

export function isAllowedEmail(email: unknown) {
  return typeof email === "string" && ALLOWED_EMAILS.includes(email.trim().toLowerCase());
}
