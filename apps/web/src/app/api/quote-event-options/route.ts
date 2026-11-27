import { readEventOptions } from '@/services/events';

export async function GET(request: Request) {
  const clientId = new URL(request.url).searchParams.get('clientId') ?? '';
  const result = await readEventOptions(clientId);
  return Response.json(result, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
