import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// As páginas da loja são geradas na hora (sem cache de páginas),
// então não é preciso R2 nem outro armazenamento pago.
export default defineCloudflareConfig({});
