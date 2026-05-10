/** @type {import('next').NextConfig} */
const nextConfig = {
  // Tell Next.js to package any `.md` files in the project root with the
  // /api/chat serverless function on Vercel. Without this, the deployed
  // function might not include site_knowledge.md and the API would 500.
  outputFileTracingIncludes: {
    "/api/chat": ["./*.md"],
  },
};

export default nextConfig;
