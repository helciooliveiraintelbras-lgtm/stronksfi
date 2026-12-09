/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/vendas.html" },
        { source: "/entrar", destination: "/entrar.html" },
        { source: "/player", destination: "/player.html" },
        { source: "/admin", destination: "/admin.html" },
        { source: "/apresentacao", destination: "/apresentacao.html" },
        { source: "/previa", destination: "/previa.html" },
        { source: "/pr%C3%A9via", destination: "/previa.html" },
        { source: "/apresenta%C3%A7%C3%A3o", destination: "/apresentacao.html" },
      ],
    };
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    }];
  },
};
export default nextConfig;
