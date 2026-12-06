/** Painel instalado no celular: abre direto em /admin, em tela cheia. Fica fora de /admin para não exigir login. */
export function GET() {
  return Response.json({
    id: "/admin",
    name: "DUA Painel",
    short_name: "DUA Painel",
    start_url: "/admin?app=1",
    scope: "/admin",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fce8ec",
    theme_color: "#5e1a33",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
