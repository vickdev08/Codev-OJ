import type { NextConfig } from 'next';
const config: NextConfig = {
  outputFileTracingIncludes: {
    '/api/admin/sandbox': ['./sandbox/voj_runner.c'],
    '/api/judge': ['./sandbox/voj_runner.c'],
  },
  poweredByHeader: false,
};
export default config;
