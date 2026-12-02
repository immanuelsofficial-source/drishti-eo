import { getHealthPayload } from '../server/commanderService.js';

interface ApiRequest {
  method?: string;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(data: unknown): void;
}

/** Serverless health endpoint for Vercel deployments. */
export default function handler(req: ApiRequest, res: ApiResponse): void {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  res.status(200).json(getHealthPayload());
}
