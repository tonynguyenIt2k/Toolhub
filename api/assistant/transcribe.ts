import {
  applyAssistantCors,
  parseRequestJsonBody,
  processAssistantTranscribe
} from '../_assistantCore';

export default async function handler(req: any, res: any) {
  applyAssistantCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const result = await processAssistantTranscribe(parseRequestJsonBody(req));
  return res.status(result.status).json(result.body);
}
