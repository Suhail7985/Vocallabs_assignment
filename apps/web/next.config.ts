import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  // Required for npm workspaces: trace deps from repo root (backend/workflow-engine)
  outputFileTracingRoot: path.join(__dirname, '../..'),
};

export default nextConfig;
